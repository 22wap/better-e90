import type { Field } from './fields'

/**
 * How sure we are that the value can be read on a 318d E90 LCI (N47):
 * - bench: published and checked on an E90 LCI bench
 * - documented: published, never checked on this car
 * - assumed: plausible, no decoding found yet
 */
export type Confidence = 'bench' | 'documented' | 'assumed'

export type Source =
  /** Sent by the car on its own on the body bus. */
  | { via: 'broadcast'; frame: string; confidence: Confidence }
  /** Answered by a control unit when asked on the OBD socket. */
  | { via: 'diagnostic'; unit: string; id: string; confidence: Confidence }
  /** Computed by whoever serves the car API, from other signals. */
  | { via: 'derived'; from: string }
  /** Wired to our own box, not to the car. */
  | { via: 'box' }

export type Signal<F extends Field = Field> = F & { source: Source; /** Highest update rate, in Hz: see `BEAT_HZ`. */ hz: number }

export const broadcast = (frame: string, confidence: Confidence = 'documented'): Source => ({ via: 'broadcast', frame, confidence })
/** Engine control unit (DDE). Identifiers and job names come from its workshop file, d70n47b0 (N47, E9x from 09/2008). */
export const dde = (id: string, confidence: Confidence = 'documented'): Source => ({ via: 'diagnostic', unit: 'DDE', id, confidence })
export const diagnostic = (unit: string, id: string, confidence: Confidence = 'assumed'): Source => ({ via: 'diagnostic', unit, id, confidence })
export const derived = (from: string): Source => ({ via: 'derived', from })
export const box: Source = { via: 'box' }

export const signal = <F extends Field>(field: F, source: Source, hz: number): Signal<F> => ({ ...field, source, hz })
