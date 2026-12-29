import type { AssistantCall } from '@e90/protocol'
import { computed, onScopeDispose, readonly, ref, shallowRef, watch } from 'vue'
import type { Place } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { openConnection } from './connection'
import { needsAnswer, type Line, type LineEvent, type Problem } from './line'
import { createSound } from './sound'
import { useMusic } from './music'
import { instructions, useTools } from './tools'

/** answered: the answer stays to be read. choosing: several places to pick from. writing: the keyboard is up. */
export type Phase = 'listening' | 'thinking' | 'speaking' | 'answered' | 'choosing' | 'done' | 'problem' | 'writing'

/** How long each state stays when nothing happens. Speaking or touching starts it again. */
const SILENCE_MS = 7000
const DONE_MS = 2600
const PROBLEM_MS = 5000
const READING_MS = 7000
const CHOOSING_MS = 15_000
const THINKING_MS = 12_000

const problems: Record<Problem | 'noMicrophone', readonly [title: string, detail: string]> = {
  notConfigured: ['L’assistant n’est pas configuré', 'Il lui faut une clé pour fonctionner'],
  unreachable: ['L’assistant ne répond pas', 'Son relais est arrêté'],
  offline: ['Pas de connexion', 'L’assistant a besoin d’internet'],
  refused: ['L’assistant est refusé', 'Le service n’accepte pas la clé ou le modèle'],
  failed: ['L’échange s’est interrompu', 'Le réseau est peut-être faible'],
  limit: ['L’assistant a assez servi', 'Réessayez un peu plus tard'],
  notInstalled: ['La dictée à bord n’est pas installée', 'L’assistant a besoin d’internet'],
  noMicrophone: ['Pas de micro', 'Vous pouvez écrire, à l’arrêt'],
}

const puzzled = ['Je n’ai pas compris', 'Dites par exemple « Emmène-moi à Melun », « Morceau suivant » ou « Température d’huile »'] as const

/** One exchange at a time, from the first word to the last. `close` hides the assistant. */
export function useExchange(close: () => void) {
  const preferences = usePreferences()
  const { movement, phase: shown } = useStage()
  const music = useMusic()

  const phase = ref<Phase>('listening')
  const heard = ref('')
  const said = ref('')
  const detail = ref('')
  const choices = shallowRef<readonly Place[]>([])
  const written = ref('')
  /** Without any network. */
  const onBoard = ref(false)
  const standing = computed(() => movement.value !== 'rolling')
  /** Writing would not help against the other problems. */
  const silenced = ref(false)
  const canWrite = computed(() => standing.value && (phase.value === 'problem' ? silenced.value : phase.value !== 'writing' && phase.value !== 'done'))

  let line: Line | null = null
  let sound: ReturnType<typeof createSound> | null = null
  let microphone: (() => number) | null = null
  /** What is on the screen belongs to the turn before: the next words take its place. */
  let stale = false
  let replied = false
  /** Calls already made for this sentence: a second look at it must not make them again. */
  const made = new Set<string>()
  /** What was asked is being done. Aborted when nobody wants it any more. */
  let doing = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined

  const spoken = () => microphone !== null
  const { list, screens, leaveFor, run } = useTools({ music, spoken })

  function after(ms: number, then: () => void) {
    clearTimeout(timer)
    timer = setTimeout(then, ms)
  }

  function enter(next: Exclude<Phase, 'thinking'>, stays: number) {
    phase.value = next
    after(stays, close)
  }

  function think() {
    phase.value = 'thinking'
    after(THINKING_MS, () => fail('failed'))
  }

  function hangUp() {
    doing.abort()
    line?.close()
    line = null
    sound?.close()
    sound = null
    microphone = null
  }

  function fail(problem: Problem | 'noMicrophone') {
    if (preferences.assistantVoice) sound?.chime('problem')
    // The chime needs the sound a little longer.
    doing.abort()
    line?.close()
    line = null
    ;[said.value, detail.value] = problems[problem]
    heard.value = ''
    choices.value = []
    silenced.value = problem === 'noMicrophone'
    enter('problem', PROBLEM_MS)
  }

  function connect(aloud: boolean) {
    const { home, work, recentPlaces, assistantEngine: engine } = preferences
    const words = [home, work, ...recentPlaces].flatMap(place => (place ? [place.name] : [])).join('. ')
    line = openConnection({ engine, instructions, tools: list(), screens: screens(), words, aloud }, { event: receive, sound: play, lost: fail })
  }

  function play(voice: ArrayBuffer) {
    sound?.say(voice, () => replied && rest())
    if (phase.value !== 'choosing') phase.value = 'speaking'
    clearTimeout(timer)
  }

  /** Nothing more is coming: the driver may go on, or let it close. */
  function rest() {
    if (choices.value.length) return enter('choosing', CHOOSING_MS)
    if (phase.value === 'speaking' || phase.value === 'thinking') enter('answered', READING_MS)
  }

  function turnThePage() {
    stale = false
    said.value = ''
    detail.value = ''
    heard.value = ''
  }

  function receive(event: LineEvent) {
    switch (event.type) {
      case 'onBoard':
        onBoard.value = true
        return
      case 'puzzled':
        ;[said.value, detail.value] = puzzled
        return
      case 'speech':
        replied = false
        made.clear()
        if (event.speaking) {
          stale = true
          doing.abort()
          after(SILENCE_MS, close)
        } else think()
        return
      case 'heard':
        if (!event.text) return
        if (stale) turnThePage()
        heard.value = event.text
        if (!event.final && phase.value !== 'thinking') enter('listening', SILENCE_MS)
        return
      case 'said':
        said.value = event.text
        if (phase.value === 'thinking') phase.value = 'speaking'
        return
      case 'calls':
        return void act(event.calls)
      case 'replied':
        replied = true
        if (!sound?.speaking()) rest()
        return
      case 'problem':
        return fail(event.problem)
    }
  }

  async function act(asked: readonly AssistantCall[]) {
    const calls = asked.filter(({ name, args }) => !made.has(name + args))
    if (!calls.length) return
    calls.forEach(({ name, args }) => made.add(name + args))
    doing.abort()
    const { signal } = (doing = new AbortController())
    const outcomes = await Promise.all(calls.map(({ name, args }) => run(name, args, signal))).catch(error => {
      if (!signal.aborted) throw error
    })
    if (!outcomes || signal.aborted || !line) return
    if (outcomes.some(outcome => 'close' in outcome)) return close()
    const found = outcomes.find(outcome => 'choices' in outcome)
    choices.value = found?.choices ?? []
    if (found) enter('choosing', CHOOSING_MS)
    else if (needsAnswer(outcomes)) think()
    else {
      const done = outcomes.filter(outcome => 'done' in outcome)
      finish(done.map(outcome => outcome.done).join('. '), done.find(outcome => outcome.detail)?.detail)
    }
    // Last: on board, the answer comes at once.
    line.report(calls, outcomes)
  }

  function finish(text: string, more: string | null = '') {
    const before = phase.value === 'done' ? said.value : ''
    // Two things done for the same sentence: the destination is the one to read.
    if (before && !more) detail.value = [detail.value, text].filter(Boolean).join(' · ')
    else {
      said.value = text
      detail.value = [more, before].filter(Boolean).join(' · ')
    }
    choices.value = []
    if (spoken() && preferences.assistantVoice) sound?.chime('done')
    enter('done', DONE_MS)
  }

  function choose(place: Place) {
    const { done, detail } = leaveFor(place)
    finish(done, detail)
  }

  function clear() {
    clearTimeout(timer)
    hangUp()
    music.release()
    turnThePage()
    written.value = ''
    choices.value = []
    replied = false
    onBoard.value = false
  }

  async function start() {
    clear()
    if (shown.value === 'off') return close()
    if (preferences.assistantEngine === 'online' && !navigator.onLine) return fail('offline')
    enter('listening', SILENCE_MS)
    connect(preferences.assistantVoice)
    const mine = (sound = createSound())
    // While it speaks, it does not listen: it would hear itself.
    const level = await mine.listen(words => void (mine.speaking() || line?.hear(words)))
    if (sound !== mine || phase.value === 'problem') return
    if (level) {
      microphone = level
      return music.hold()
    }
    fail('noMicrophone')
  }

  function write() {
    clear()
    phase.value = 'writing'
  }

  function submit(text = written.value) {
    if (!text.trim()) return
    if (!line) connect(false)
    turnThePage()
    made.clear()
    heard.value = text.trim()
    written.value = ''
    think()
    line!.write(heard.value)
  }

  // Ready before the end of the sentence.
  watch(written, text => {
    if (text && !line && phase.value === 'writing') connect(false)
  })
  watch([movement, shown], ([moving, now]) => {
    if (now === 'off' || (moving === 'rolling' && phase.value === 'writing')) close()
  })
  onScopeDispose(clear)

  return {
    phase: readonly(phase),
    heard: readonly(heard),
    said: readonly(said),
    detail: readonly(detail),
    choices,
    written,
    canWrite,
    onBoard: readonly(onBoard),
    /** 0 to 1: whoever is speaking, at this instant. */
    level: () => (phase.value === 'speaking' || sound?.speaking() ? (sound?.voiceLevel() ?? 0) : (microphone?.() ?? 0)),
    start,
    stop: clear,
    write,
    submit,
    choose,
  }
}
