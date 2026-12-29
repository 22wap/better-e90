import { inflateRawSync } from 'node:zlib'
import type { DangerKind } from '../../apps/screen/src/danger/file'

/** A camera as its publisher gives it. */
export type Camera = {
  longitude: number
  latitude: number
  kind: DangerKind
  /** km/h, null when it watches something else than speed. */
  limit: number | null
  /** Said by the publisher to watch both directions. */
  bothWays: boolean
  /** Metres by which the figures given may be wrong. */
  vague: number
}

/** The message is for whoever gave the file. */
export class Unreadable extends Error {}

type SourceFile = { name: string; text: string; date: Date | null }

const TOO_BIG = 'Archive trop grosse une fois ouverte'

const METROPOLE = { west: -5.6, south: 41.2, east: 9.8, north: 51.3 }

/** `null`: not something a car must know of. Lufop says it with words, in the row or in the name of the file. */
const WORDS: [RegExp, DangerKind | null][] = [
  [/tron.*(fin|sortie)|(fin|sortie).*tron/, null],
  [/poids?.lourd|poids|hauteur|peage/, null],
  [/tron|section|moyenne/, 'average'],
  [/feu/, 'redLight'],
  [/niveau/, 'crossing'],
  [/covoit/, 'lane'],
  [/chantier|mobile|temporaire/, 'mobile'],
]

/** Codes of the Ministry of the Interior, then those of the iGO and Radardroid files Lufop derives from. */
const CODES: Record<string, DangerKind | null> = {
  ETF: 'fixed', ETT: 'fixed', ETD: 'fixed', ETU: 'fixed', ETVM: 'average', ETFR: 'redLight', ETPN: 'crossing',
  1: 'fixed', 2: 'redLight', 3: 'redLight', 4: 'average', 5: 'mobile', 11: 'redLight', 22: 'redLight', 41: 'average', 42: null,
  61: 'fixed', 69: 'redLight', 81: null, 82: null, 84: null, 85: 'crossing', 91: null,
}

const COLUMNS = {
  longitude: /^(x|lon|lng)/,
  latitude: /^(y|lat)/,
  code: /^type/,
  limit: /^(speed|vitesse|vma)/,
  ways: /^dirtype/,
  name: /^(name|nom|desc)/,
}
type Column = keyof typeof COLUMNS
type Columns = Partial<Record<Column, number>>

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Excel in French writes 2,35 where everybody else writes 2.35. */
const number = (text = '') => (text.trim() ? Number(text.trim().replace(',', '.')) : NaN)

export function decode(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** The text files of a ZIP archive. `most`: bytes they may take once unpacked, all together. */
export function unzip(bytes: Buffer, most = 2 ** 30): SourceFile[] {
  const end = bytes.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'))
  if (end < 0) throw new Unreadable('Archive incomplète')
  const files: SourceFile[] = []
  let entry = bytes.readUInt32LE(end + 16)
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left--) {
    const method = bytes.readUInt16LE(entry + 10)
    const [time, day] = [bytes.readUInt16LE(entry + 12), bytes.readUInt16LE(entry + 14)]
    const size = bytes.readUInt32LE(entry + 20)
    const nameLength = bytes.readUInt16LE(entry + 28)
    const start = bytes.readUInt32LE(entry + 42)
    const name = bytes.toString('latin1', entry + 46, entry + 46 + nameLength)
    entry += 46 + nameLength + bytes.readUInt16LE(entry + 30) + bytes.readUInt16LE(entry + 32)
    if (!/\.(csv|asc|txt)$/i.test(name)) continue
    const from = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28)
    const packed = bytes.subarray(from, from + size)
    const date = new Date((day >> 9) + 1980, ((day >> 5) & 15) - 1, day & 31, time >> 11, (time >> 5) & 63)
    const content = method === 0 ? packed : inflate(packed, most)
    most -= content.length
    if (most < 0) throw new Unreadable(TOO_BIG)
    files.push({ name, text: decode(content), date })
  }
  return files
}

/** Stops as soon as there is too much of it. */
function inflate(packed: Buffer, most: number) {
  try {
    return inflateRawSync(packed, { maxOutputLength: most + 1 })
  } catch (error) {
    throw new Unreadable((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE' ? TOO_BIG : 'Archive abîmée')
  }
}

/** Rows of cells, whatever separates them. A quoted cell may hold a separator or a new line. */
function table(text: string) {
  const head = text.slice(0, 2000)
  const separator = head.includes('\t') ? '\t' : head.replace(/^;.*$/gm, '').includes(';') ? ';' : ','
  const rows: string[][] = [['']]
  let quoted = false
  for (const letter of text.replace(/^\uFEFF/, '')) {
    const row = rows.at(-1)!
    if (letter === '"') quoted = !quoted
    else if (letter === separator && !quoted) row.push('')
    else if (letter === '\n' && !quoted) rows.push([''])
    else row[row.length - 1] += letter === '\n' ? ' ' : letter
  }
  // A line that starts with a semicolon is a remark in the files of the GPS world.
  return rows.map(cells => cells.map(cell => cell.trim())).filter(cells => cells.length > 1 && cells[0] !== '')
}

function columnsOf(rows: string[][]): Columns {
  const first = rows[0]!
  if (Number.isNaN(number(first[0]))) {
    const titles = first.map(plain)
    const found = Object.entries(COLUMNS).map(([column, title]) => [column, titles.findIndex(text => title.test(text))] as const)
    return Object.fromEntries(found.filter(([, at]) => at >= 0))
  }
  // Longitude first is the rule; a latitude of western Europe tells when it was not followed.
  const [longitude, latitude] = number(first[0]) > 36 && number(first[1]) < 36 ? [1, 0] : [0, 1]
  const coded = first.length >= 5 && !Number.isNaN(number(first[2]))
  return coded ? { longitude, latitude, code: 2, limit: 3, ways: 4 } : { longitude, latitude, name: 2 }
}

function kindOf(code: string, words: string): DangerKind | null {
  for (const [pattern, kind] of WORDS) if (pattern.test(words)) return kind
  return code in CODES ? CODES[code]! : 'fixed'
}

/** « Radar Fixe FR 50 », « 1757Fixe@50 D186 », or the number in « FrFixe50.csv ». */
const limitIn = (text: string) => /@(\d{2,3})/.exec(text)?.[1] ?? /(?:^|\D)([2-9]0|1[1-3]0)(?: ?km\/h)?$/.exec(text)?.[1] ?? null

const vagueness = (figures: string) => 110_000 / 10 ** (figures.split(/[.,]/)[1]?.length ?? 0)

/** Cameras of the French mainland and Corsica, each of them once. */
export function readCameras(files: SourceFile[]): Camera[] {
  const cameras = new Map<string, Camera>()
  for (const { name, text } of files) {
    const rows = table(text)
    if (!rows.length) continue
    const columns = columnsOf(rows)
    const file = plain(name.replace(/^.*\//, '').replace(/\.\w+$/, ''))
    for (const cells of rows) {
      const cell = (column: Column) => cells[columns[column] ?? -1] ?? ''
      const [longitude, latitude] = [number(cell('longitude')), number(cell('latitude'))]
      const { west, south, east, north } = METROPOLE
      if (!(longitude > west && longitude < east && latitude > south && latitude < north)) continue
      const words = columns.name === undefined ? '' : plain(cells.slice(columns.name).join(' '))
      const kind = kindOf(cell('code'), `${file} ${words}`)
      if (!kind) continue
      const given = number(cell('limit')) || Number(limitIn(words) ?? limitIn(file))
      const watchesSpeed = kind === 'fixed' || kind === 'average' || kind === 'mobile'
      const key = `${kind} ${longitude.toFixed(4)} ${latitude.toFixed(4)}`
      const limit = watchesSpeed && given >= 20 && given <= 130 ? given : (cameras.get(key)?.limit ?? null)
      const vague = Math.max(vagueness(cell('longitude')), vagueness(cell('latitude')))
      cameras.set(key, { longitude, latitude, kind, limit, bothWays: cell('ways') === '2', vague })
    }
  }
  return [...cameras.values()]
}
