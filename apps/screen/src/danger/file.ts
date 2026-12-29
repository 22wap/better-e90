/** What is written by `scripts/danger-zones/`, given by the mirror and read by the screen. */
export const dangerKinds = ['fixed', 'average', 'redLight', 'crossing', 'lane', 'mobile'] as const
export type DangerKind = (typeof dangerKinds)[number]

/** Who publishes the cameras, and the day of their file. The licences ask for both to be shown. */
export type DangerSource = { name: string; licence: string; url: string; /** YYYY-MM-DD */ date: string }

export type DangerFile = { source: DangerSource; dangers: DangerRow[] }
export type DangerRow = [
  longitude: number,
  latitude: number,
  kind: DangerKind,
  /** km/h, 0 when it watches something else than speed. */
  limit: number,
  /** Metres of the zone before and after the camera, along the road below when it is known, otherwise the way one drives. */
  before: number,
  after: number,
  bothWays: 0 | 1,
  /** The road watched, in the direction of the traffic: millionths of a degree, each point told from the previous one. null outside the map on board. */
  road: number[] | null,
  /** Metres from the start of that road to the camera. */
  along: number,
]

/** `index.json` of the mirror: what it has, by kind of data. */
export type MirrorIndex = { dangerZones?: DangerEntry }
/** `file`: its address beside the index, never given twice to different contents. */
export type DangerEntry = { file: string; source: string; /** YYYY-MM-DD */ date: string; count: number; bytes: number }

export const LUFOP = 'Lufop'
/** Days. Lufop knows more than the State, and says it sooner: within a month, it is the better one. */
const LUFOP_AHEAD = 31
const DAY_MS = 86_400_000

/** The one rule between two files, on the mirror as on the screen: the most recent wins, Lufop being taken for a month younger than it is. */
export const freshness = (source: string, date: string) => Date.parse(date) / DAY_MS + (source === LUFOP ? LUFOP_AHEAD : 0)

/** A file cut short, or of another country. The sources do not cover the same area: only a gulf between them tells something. */
export const tooFew = (count: number, known: number) => count < known / 5

export function openDangers(text: string): DangerFile {
  const { source, dangers } = JSON.parse(text) as DangerFile
  if (typeof source.name !== 'string' || typeof source.licence !== 'string' || !Date.parse(source.date) || !Array.isArray(dangers)) {
    throw new Error('Not a file of danger zones')
  }
  return { source, dangers }
}
