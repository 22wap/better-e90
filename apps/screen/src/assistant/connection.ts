import type { AssistantTool } from '@e90/protocol'
import type { Preferences } from '../preferences/preferences'
import { needsAnswer, type Handlers, type Line, type LineEvent, type Problem } from './line'
import { openOnBoard } from './onboard'
import { openRelay } from './relay'

/** How long the network is given, to be there and then to answer, before going on without it. */
const READY_MS = 2000
const ANSWER_MS = 5000
/** A network that failed is left alone for a while. */
const REST_MS = 60_000

type Options = {
  engine: Preferences['assistantEngine']
  instructions: string
  tools: readonly AssistantTool[]
  screens: readonly string[]
  words: string
  aloud: boolean
}

let resting = 0

/**
 * One exchange, online or on board. In `auto`, the network has the first word: when it fails, what was said since its last answer
 * is given again to the engine on board, and the driver has nothing to repeat.
 */
export function openConnection({ engine, instructions, tools, screens, words, aloud }: Options, handlers: Handlers): Line {
  const goOnBoard = () => {
    handlers.event({ type: 'onBoard' })
    return openOnBoard({ words, screens, aloud }, handlers)
  }
  if (engine === 'onboard' || (engine === 'auto' && (!navigator.onLine || performance.now() < resting))) return goOnBoard()
  const start = { instructions, tools, aloud }
  if (engine === 'online') return openRelay(start, handlers)

  /** Said or written, and not answered yet. */
  let kept: (ArrayBuffer | string)[] = []
  /** Something was asked online that only the model can finish. */
  let owed = false
  let online = true
  let patience = setTimeout(takeOver, READY_MS)

  function expect(ms: number) {
    clearTimeout(patience)
    patience = setTimeout(takeOver, ms)
  }

  function takeOver() {
    clearTimeout(patience)
    online = false
    line.close()
    resting = performance.now() + REST_MS
    line = goOnBoard()
    for (const said of kept.splice(0)) typeof said === 'string' ? line.write(said) : line.hear(said)
  }

  function lost(problem: Problem) {
    if (!owed) return takeOver()
    clearTimeout(patience)
    handlers.lost(problem)
  }

  function follow(event: LineEvent) {
    if (event.type === 'problem') return lost(event.problem)
    if (event.type === 'ready' || event.type === 'said' || (event.type === 'speech' && event.speaking)) clearTimeout(patience)
    else if (event.type === 'speech') expect(ANSWER_MS)
    else if (event.type === 'calls' || event.type === 'replied') {
      clearTimeout(patience)
      kept = []
      owed = false
    }
    handlers.event(event)
  }

  let line = openRelay(start, { ...handlers, event: follow, lost })

  return {
    hear(sound) {
      if (online) kept.push(sound)
      line.hear(sound)
    },
    write(text) {
      if (online) kept.push(text)
      line.write(text)
    },
    report(calls, outcomes) {
      owed = needsAnswer(outcomes)
      line.report(calls, outcomes)
    },
    close() {
      clearTimeout(patience)
      line.close()
    },
  }
}
