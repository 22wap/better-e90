import type { Outcome } from '../tools'
import { needsAnswer, type Handlers, type Line } from '../line'
import type { Heard } from './dictation'
import { understand, type Understood } from './grammar'
import { speak } from './voice'
import type { Asked, Told } from './worker'

/** Put there by `scripts/fetch-dictation.ts`. */
const BASE = () => new URL(`${import.meta.env.BASE_URL}dictation/`, location.href).href
/** The engine holds about 110 MB: it goes when nobody speaks to it any more. */
const KEPT_MS = 180_000

let worker: Worker | undefined
let leaving: ReturnType<typeof setTimeout> | undefined
/** The engine may be late: it can still be writing what was said in the exchange before. */
let exchanges = 0

function leave() {
  worker?.terminate()
  worker = undefined
}

function answerOf(outcomes: readonly Outcome[]) {
  const choices = outcomes.find(outcome => 'choices' in outcome)?.choices
  if (choices) return choices.length > 1 ? 'Lequel ?' : 'Est-ce bien ici ?'
  return outcomes.flatMap(outcome => ('tell' in outcome ? [outcome.tell] : [])).join('. ')
}

/** `words`: names this driver is likely to say. `screens`: the pages that can be opened. */
type Options = { words: string; screens: readonly string[]; aloud: boolean }

/** One exchange without any network: a small engine writes what is said, and a grammar reads it. */
export function openOnBoard({ words, screens, aloud }: Options, handlers: Handlers): Line {
  const exchange = exchanges++
  let listening = false
  let speaking = false
  let choosing = false
  /** What was understood at a pause, while the sentence is heard again as a whole. */
  let foreseen: Understood | null = null
  /** The sentence was answered at a pause: what the engine still says about it is late. */
  let answered = false
  let calls = 0
  let hush: (() => void) | null = null

  const ask = (asked: Asked, given: Transferable[] = []) => worker?.postMessage(asked, given)

  function listen() {
    listening = true
    clearTimeout(leaving)
    worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Told>) => {
      if (data.exchange !== exchange) return
      if ('failed' in data) fail()
      else follow(data)
    }
    worker.onerror = fail
    ask({ listen: words, exchange, base: BASE() })
  }

  function fail() {
    leave()
    handlers.lost('notInstalled')
  }

  function follow({ text, pause }: Heard) {
    if (answered) {
      answered = pause !== 'over'
      return
    }
    if (!speaking) {
      speaking = true
      handlers.event({ type: 'speech', speaking: true })
    }
    if (pause === 'over') return conclude(text, understand(text, { screens, choosing }) ?? foreseen)
    if (foreseen) return
    handlers.event({ type: 'heard', text, final: false })
    if (pause === 'none') return
    const understood = understand(text, { screens, choosing })
    if (!understood || (understood.open && pause === 'short')) return
    if (understood.open) {
      foreseen = understood
      handlers.event({ type: 'speech', speaking: false })
    } else {
      answered = true
      conclude(text, understood)
    }
    ask({ finish: understood.open ? 'again' : 'now' })
  }

  function conclude(text: string, understood: Understood | null) {
    foreseen = null
    speaking = false
    handlers.event({ type: 'heard', text, final: true })
    handlers.event({ type: 'speech', speaking: false })
    act(understood)
  }

  function act(understood: Understood | null) {
    if (!understood) {
      handlers.event({ type: 'puzzled' })
      return handlers.event({ type: 'replied' })
    }
    handlers.event({ type: 'calls', calls: understood.orders.map(({ name, args }) => ({ id: String(calls++), name, args: JSON.stringify(args) })) })
  }

  return {
    hear(sound) {
      if (!listening) listen()
      // It would hear itself.
      if (!hush) ask({ sound }, [sound])
    },
    write: text => act(understand(text, { screens, choosing })),
    report(_, outcomes) {
      choosing = outcomes.some(outcome => 'choices' in outcome)
      if (!needsAnswer(outcomes)) return
      const text = answerOf(outcomes)
      handlers.event({ type: 'said', text })
      const replied = () => {
        hush = null
        handlers.event({ type: 'replied' })
      }
      hush = aloud ? speak(text, replied) : null
      if (!hush) replied()
    },
    close() {
      hush?.()
      if (!listening || !worker) return
      worker.onmessage = null
      ask({ rest: true })
      leaving = setTimeout(leave, KEPT_MS)
    },
  }
}

/** Its files are there. A development server answers a missing file with the page itself. */
export async function isInstalled() {
  const response = await fetch(`${BASE()}fr-de.tzf`, { method: 'HEAD' }).catch(() => null)
  return response !== null && response.ok && !response.headers.get('content-type')?.startsWith('text/html')
}
