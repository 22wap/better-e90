import type { AssistantCall, AssistantEvent } from '@e90/protocol'
import { computed, onScopeDispose, readonly, ref, shallowRef, watch } from 'vue'
import { useDisplay } from '../device'
import type { Place } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { openRelay, type Problem, type Relay } from './relay'
import { createSound } from './sound'
import { useMusic } from './music'
import { instructions, useTools, type Outcome } from './tools'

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
  limit: ['L’échange a assez duré', 'Rappelez l’assistant pour continuer'],
  noMicrophone: ['Pas de micro', 'Vous pouvez écrire, à l’arrêt'],
}

/** One exchange at a time, from the first word to the last. `close` hides the assistant. */
export function useExchange(close: () => void) {
  const preferences = usePreferences()
  const { movement } = useStage()
  const { on: lit } = useDisplay()
  const music = useMusic()

  const phase = ref<Phase>('listening')
  const heard = ref('')
  const said = ref('')
  const detail = ref('')
  const choices = shallowRef<readonly Place[]>([])
  const written = ref('')
  const standing = computed(() => movement.value !== 'rolling')
  /** Writing would not help against the other problems. */
  const silenced = ref(false)
  const canWrite = computed(() => standing.value && (phase.value === 'problem' ? silenced.value : phase.value !== 'writing' && phase.value !== 'done'))

  let relay: Relay | null = null
  let sound: ReturnType<typeof createSound> | null = null
  let microphone: (() => number) | null = null
  /** No microphone here: next time, straight to the keyboard. */
  let mute = false
  /** What is on the screen belongs to the turn before: the next words take its place. */
  let stale = false
  let replied = false
  /** Calls already made for this sentence: a second look at it must not make them again. */
  const made = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const spoken = () => microphone !== null
  const { tools, leaveFor, run } = useTools({ music, spoken })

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
    relay?.close()
    relay = null
    sound?.close()
    sound = null
    microphone = null
  }

  function fail(problem: Problem | 'noMicrophone') {
    if (preferences.assistantVoice) sound?.chime('problem')
    // The chime needs the sound a little longer.
    relay?.close()
    relay = null
    ;[said.value, detail.value] = problems[problem]
    heard.value = ''
    choices.value = []
    silenced.value = problem === 'noMicrophone'
    enter('problem', PROBLEM_MS)
  }

  function connect(aloud: boolean) {
    relay = openRelay({ event: receive, sound: play, lost: fail })
    relay.send({ type: 'start', instructions, tools, aloud })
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

  function receive(event: AssistantEvent) {
    switch (event.type) {
      case 'speech':
        replied = false
        made.clear()
        if (event.speaking) {
          stale = true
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
    const current = relay
    const calls = asked.filter(({ name, args }) => !made.has(name + args))
    if (!calls.length) return
    calls.forEach(({ name, args }) => made.add(name + args))
    const outcomes = await Promise.all(calls.map(({ name, args }) => run(name, args)))
    // Closed in the meantime.
    if (!current || relay !== current) return
    if (outcomes.some(outcome => 'close' in outcome)) return close()
    const found = outcomes.find(outcome => 'choices' in outcome)
    const reply = outcomes.some(outcome => !('done' in outcome))
    current.send({ type: 'results', results: calls.map(({ id }, i) => ({ id, output: tell(outcomes[i]!) })), reply })
    choices.value = found?.choices ?? []
    if (found) enter('choosing', CHOOSING_MS)
    else if (reply) think()
    else {
      const done = outcomes.filter(outcome => 'done' in outcome)
      finish(done.map(outcome => outcome.done).join('. '), done.find(outcome => outcome.detail)?.detail)
    }
  }

  function tell(outcome: Outcome) {
    if ('done' in outcome) return [outcome.done, outcome.detail].filter(Boolean).join(', ')
    if ('tell' in outcome) return outcome.tell
    if ('close' in outcome) return ''
    return `Several places, already on the screen:\n${outcome.choices.map(({ name, detail }, i) => `${i + 1}. ${name}, ${detail ?? ''}`).join('\n')}`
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
  }

  async function start() {
    clear()
    if (!navigator.onLine) return fail('offline')
    if (mute) return standing.value ? write() : fail('noMicrophone')
    enter('listening', SILENCE_MS)
    connect(preferences.assistantVoice)
    const mine = (sound = createSound())
    // While it speaks, it does not listen: it would hear itself.
    const level = await mine.listen(words => void (mine.speaking() || relay?.sendSound(words)))
    if (sound !== mine || phase.value === 'problem') return
    if (level) {
      microphone = level
      return music.hold()
    }
    mute = true
    fail('noMicrophone')
  }

  function write() {
    clear()
    phase.value = 'writing'
  }

  function submit(text = written.value) {
    if (!text.trim()) return
    if (!relay) connect(false)
    turnThePage()
    made.clear()
    heard.value = text.trim()
    written.value = ''
    relay!.send({ type: 'text', text: heard.value })
    think()
  }

  // Ready before the end of the sentence.
  watch(written, text => {
    if (text && !relay && phase.value === 'writing') connect(false)
  })
  watch([movement, lit], ([moving, on]) => {
    if (!on || (moving === 'rolling' && phase.value === 'writing')) close()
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
    /** 0 to 1: whoever is speaking, at this instant. */
    level: () => (phase.value === 'speaking' || sound?.speaking() ? (sound?.voiceLevel() ?? 0) : (microphone?.() ?? 0)),
    start,
    stop: clear,
    write,
    submit,
    choose,
  }
}
