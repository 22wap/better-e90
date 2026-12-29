import type { CheckControlSeverity } from '@e90/protocol'

export type Notice = {
  /** Two notices with the same id are the same one, told differently. */
  id: string
  severity: CheckControlSeverity
  text: string
  /** Seconds on screen, from the moment it was told. null: as long as it is true. May change on the way. */
  lasting: number | null
  /** Seconds during which the same thing is not told a second time. */
  silence: number
}

export const MAX_VISIBLE = 3

const rank: Record<CheckControlSeverity, number> = { stop: 0, warning: 1, info: 2 }

/** Decides what deserves the driver's eyes, and for how long. Times in seconds. */
export function createQueue() {
  /** In order of arrival. Those whose time is over stay as long as they are true, so that they are not told again. */
  const entries = new Map<string, { notice: Notice; since: number; hushed: boolean; standing: boolean }>()
  const toldAt = new Map<string, number>()

  function tell(notice: Notice, now: number, standing: boolean) {
    const known = entries.get(notice.id)
    if (known?.standing) {
      known.notice = notice
      return
    }
    const silent = now - (toldAt.get(notice.id) ?? -Infinity) < notice.silence
    if (!silent) toldAt.set(notice.id, now)
    entries.set(notice.id, { notice, since: now, hushed: silent, standing })
  }

  const ends = () => [...entries.values()].map(({ notice, since, hushed }) => ({ notice, until: hushed ? -Infinity : since + (notice.lasting ?? Infinity) }))

  return {
    /** Everything that is true now. What is no longer in the list goes away. */
    sync(notices: readonly Notice[], now: number) {
      const ids = new Set(notices.map(({ id }) => id))
      for (const [id, { standing }] of entries) if (standing && !ids.has(id)) entries.delete(id)
      for (const notice of notices) tell(notice, now, true)
    },
    /** Something that just happened. */
    push: (notice: Notice, now: number) => tell(notice, now, false),
    dismiss(id: string) {
      const entry = entries.get(id)
      if (entry) entry.hushed = true
    },
    /** Most severe first, then in order of arrival. The others are only counted elsewhere. */
    visible: (now: number): Notice[] =>
      ends()
        .filter(({ until }) => until > now)
        .map(({ notice }) => notice)
        .sort((a, b) => rank[a.severity] - rank[b.severity])
        .slice(0, MAX_VISIBLE),
    /** When the next one goes away by itself, Infinity when none will. */
    nextEnd: (now: number) => Math.min(...ends().map(({ until }) => until).filter(until => until > now), Infinity),
  }
}
