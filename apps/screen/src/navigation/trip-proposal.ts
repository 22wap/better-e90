import { metresBetween } from './geometry'
import type { Place } from './types'

export type Usual = 'home' | 'work'

export type ProposalInput = {
  /** null while the car does not say. */
  ignition: boolean | null
  /** Not driving yet. */
  parked: boolean
  /** The driver has the place of the card before their eyes. */
  visible: boolean
  /** A destination is set. */
  guided: boolean
  /** Where one would go from here, null for nowhere, undefined while the position is unknown. */
  way: Usual | null | undefined
  /** Without an answer, the trip starts. */
  startsAlone: boolean
}

export type Proposal = { to: Usual; /** When it runs out, on the clock given to `update`. */ until: number }

export const ANSWER_MS = 20_000

/** Metres: the car may sleep a few streets away. */
const NEAR = 400
/** With home and work close to each other, being near one must still tell it from the other. */
const NEAR_SHARE = 1 / 3

type Spot = Pick<Place, 'longitude' | 'latitude'>

/** Near home, to work; near work, to home; elsewhere nowhere. */
export function usualWay(here: Spot, home: Spot, work: Spot): Usual | null {
  const metres = (a: Spot, b: Spot) => metresBetween([a.longitude, a.latitude], [b.longitude, b.latitude])
  const near = Math.min(NEAR, metres(home, work) * NEAR_SHARE)
  if (metres(here, home) < near) return 'work'
  return metres(here, work) < near ? 'home' : null
}

/** Proposes one trip per start: the ignition coming on, or already on when the screen wakes up. */
export function createTripProposal(accept: (to: Usual) => void) {
  /** Nothing was answered yet since this start. */
  let open = false
  let proposal: Proposal | null = null
  let ignition = false

  function close() {
    open = false
    proposal = null
  }

  return {
    /** Call it when anything changes, and when the proposal runs out. `now` in milliseconds. */
    update(input: ProposalInput, now: number): Proposal | null {
      if (input.ignition && !ignition) open = true
      // A lost link says nothing of the ignition.
      ignition = input.ignition ?? ignition
      if (!ignition) close()
      if (!open) return null
      if (input.guided) close()
      // Something else covers it: it comes back whole afterwards.
      else if (!input.visible) proposal = null
      else if (proposal && now >= proposal.until) {
        const { to } = proposal
        close()
        if (input.startsAlone) accept(to)
      } else if (!proposal && input.way) proposal = { to: input.way, until: now + ANSWER_MS }
      // On the way already, from somewhere else.
      if (open && !proposal && !input.parked && input.way === null) close()
      return proposal
    },
    accept() {
      if (!proposal) return
      const { to } = proposal
      close()
      accept(to)
    },
    refuse: close,
  }
}
