import type { AssistantCall, AssistantEvent, AssistantProblem } from '@e90/protocol'
import type { Outcome } from './tools'

/** The relay may be missing, and so may the files of the dictation on board. */
export type Problem = AssistantProblem | 'unreachable' | 'notInstalled'

/** What an exchange is told. `onBoard`: from now on, without any network. `puzzled`: nothing was understood. */
export type LineEvent = AssistantEvent | { type: 'onBoard' } | { type: 'puzzled' }
export type Handlers = { event(event: LineEvent): void; /** The voice of the assistant. */ sound(sound: ArrayBuffer): void; lost(problem: Problem): void }

/** Who listens to the driver during one exchange, online or on board. */
export type Line = {
  /** 16 bits, mono, `ASSISTANT_SAMPLE_RATE`. */
  hear(sound: ArrayBuffer): void
  /** Written instead of said. */
  write(text: string): void
  /** What the calls gave, in their order. */
  report(calls: readonly AssistantCall[], outcomes: readonly Outcome[]): void
  close(): void
}

/** Nothing is left to say about what is done. */
export const needsAnswer = (outcomes: readonly Outcome[]) => outcomes.some(outcome => !('done' in outcome))
