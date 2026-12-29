import type { Point } from '../../types'

/**
 * Two files, read as they are, without parsing:
 * - `places.bin`: every town, street and place, kept in memory. A signature, the size of a JSON header, the header, then arrays.
 * - `numbers.bin`: the house numbers, one block per town, read only when needed.
 */
export const SIGNATURE = 0x45393031

/** West, south, east, north: same as the map. */
export const AREA = [1.44, 48.12, 3.56, 49.24] as const
export const STREET = 0
export const TOWN = 1

/** Two bytes per coordinate, about 2 m. */
const STEPS = 65535
/** House numbers are more precise: about 1 m. */
export const NUMBER_SCALE = 1e5

export const isInArea = ([longitude, latitude]: Point) =>
  longitude >= AREA[0] && longitude <= AREA[2] && latitude >= AREA[1] && latitude <= AREA[3]
export const packLongitude = (longitude: number) => Math.round(((longitude - AREA[0]) / (AREA[2] - AREA[0])) * STEPS)
export const packLatitude = (latitude: number) => Math.round(((latitude - AREA[1]) / (AREA[3] - AREA[1])) * STEPS)
export const unpackLongitude = (step: number) => AREA[0] + (step / STEPS) * (AREA[2] - AREA[0])
export const unpackLatitude = (step: number) => AREA[1] + (step / STEPS) * (AREA[3] - AREA[1])

export type Town = {
  name: string
  postcode: string
  /** Other names it answers to: a town merged into this one, the district. */
  also: string[]
  /** West, south, east, north of its addresses. */
  box: [number, number, number, number]
  /** Start and size of its block in `numbers.bin`. */
  numbers: [number, number]
}

/** What a kind of place is called: `Gare`. Streets have none. */
export type Kind = { label: string | null; also: string[] }

const ARRAYS = {
  /** UTF-8 names one after the other, and where each starts. */
  nameText: Uint8Array,
  nameStart: Uint32Array,
  /** Sum of the shares of the words of each name. */
  nameWeight: Uint16Array,
  /** The entries of a name follow each other: its first one. */
  nameEntry: Uint32Array,
  /** Sorted words, one per line. */
  wordText: Uint8Array,
  /** What it is worth in what is asked: the rarer, the heavier. */
  wordWeight: Uint8Array,
  /** What it is worth in a name: less for one that only tells the kind of place. */
  wordShare: Uint8Array,
  /** Names that have each word: increasing numbers, written as variable-length differences, doubled, plus 1 when it is only a nickname. */
  wordStart: Uint32Array,
  wordNames: Uint8Array,
  entryTown: Uint16Array,
  entryLongitude: Uint16Array,
  entryLatitude: Uint16Array,
  entryKind: Uint8Array,
  /** 0..255 */
  entryFame: Uint8Array,
}
type ArrayName = keyof typeof ARRAYS
export type PlaceIndex = { towns: Town[]; kinds: Kind[]; suffixes: string[] } & { [name in ArrayName]: InstanceType<(typeof ARRAYS)[name]> }
type Header = Pick<PlaceIndex, 'towns' | 'kinds' | 'suffixes'> & { sizes: Record<ArrayName, number> }

const aligned = (size: number) => (size + 3) & ~3
const arrayNames = Object.keys(ARRAYS) as ArrayName[]

export function writeIndex(index: PlaceIndex) {
  const { towns, kinds, suffixes } = index
  const sizes = Object.fromEntries(arrayNames.map(name => [name, index[name].length])) as Header['sizes']
  const header = new TextEncoder().encode(JSON.stringify({ towns, kinds, suffixes, sizes } satisfies Header))
  const arraysStart = aligned(8 + header.length)
  const file = new Uint8Array(arrayNames.reduce((size, name) => size + aligned(index[name].byteLength), arraysStart))
  new Uint32Array(file.buffer, 0, 2).set([SIGNATURE, header.length])
  file.set(header, 8)
  let at = arraysStart
  for (const name of arrayNames) {
    const { buffer, byteOffset, byteLength } = index[name]
    file.set(new Uint8Array(buffer, byteOffset, byteLength), at)
    at += aligned(byteLength)
  }
  return file
}

export function readIndex(file: ArrayBuffer): PlaceIndex {
  const [signature, headerSize = 0] = new Uint32Array(file, 0, 2)
  if (signature !== SIGNATURE) throw new Error('Not a place index')
  const { sizes, ...header } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, headerSize))) as Header
  let at = aligned(8 + headerSize)
  const arrays = arrayNames.map(name => {
    const array = new ARRAYS[name](file, at, sizes[name])
    at += aligned(array.byteLength)
    return [name, array]
  })
  return { ...header, ...Object.fromEntries(arrays) }
}

/** Whole numbers on as few bytes as possible. */
export class ByteWriter {
  private bytes = new Uint8Array(1024)
  size = 0
  unsigned(value: number) {
    if (this.size + 5 > this.bytes.length) {
      const longer = new Uint8Array(this.bytes.length * 2)
      longer.set(this.bytes)
      this.bytes = longer
    }
    for (; value > 127; value >>>= 7) this.bytes[this.size++] = (value & 127) | 128
    this.bytes[this.size++] = value
  }
  signed(value: number) {
    this.unsigned(((value << 1) ^ (value >> 31)) >>> 0)
  }
  done() {
    return this.bytes.slice(0, this.size)
  }
}

export class ByteReader {
  constructor(
    private bytes: Uint8Array,
    public at = 0,
  ) {}
  unsigned() {
    let value = 0
    for (let shift = 0; ; shift += 7) {
      const byte = this.bytes[this.at++]!
      value |= (byte & 127) << shift
      if (byte < 128) return value >>> 0
    }
  }
  signed() {
    const value = this.unsigned()
    return (value >>> 1) ^ -(value & 1)
  }
}

/** The house numbers of a town, street by street. */
export type Numbers = {
  /** The entry of each street, and its first number. */
  streets: Uint32Array
  first: Uint32Array
  values: Uint16Array
  /** In `suffixes`; 0 for none. */
  suffixes: Uint8Array
  /** Degrees times NUMBER_SCALE. */
  longitudes: Int32Array
  latitudes: Int32Array
}
export type StreetNumbers = { entry: number; numbers: { value: number; suffix: number; longitude: number; latitude: number }[] }

/** Streets by entry, numbers in order. */
export function writeNumbers(streets: StreetNumbers[]) {
  const writer = new ByteWriter()
  writer.unsigned(streets.length)
  writer.unsigned(streets.reduce((count, { numbers }) => count + numbers.length, 0))
  let entryBefore = 0
  let longitudeBefore = 0
  let latitudeBefore = 0
  for (const { entry, numbers } of streets) {
    writer.unsigned(entry - entryBefore)
    writer.unsigned(numbers.length)
    entryBefore = entry
    let valueBefore = 0
    for (const { value, suffix, longitude, latitude } of numbers) {
      // Most numbers have no suffix: it takes one bit.
      writer.unsigned(((value - valueBefore) << 1) | (suffix ? 1 : 0))
      if (suffix) writer.unsigned(suffix)
      writer.signed(longitude - longitudeBefore)
      writer.signed(latitude - latitudeBefore)
      valueBefore = value
      longitudeBefore = longitude
      latitudeBefore = latitude
    }
  }
  return writer.done()
}

export function readNumbers(block: Uint8Array): Numbers {
  const reader = new ByteReader(block)
  const streetCount = reader.unsigned()
  const count = reader.unsigned()
  const numbers: Numbers = {
    streets: new Uint32Array(streetCount),
    first: new Uint32Array(streetCount + 1),
    values: new Uint16Array(count),
    suffixes: new Uint8Array(count),
    longitudes: new Int32Array(count),
    latitudes: new Int32Array(count),
  }
  let entry = 0
  let longitude = 0
  let latitude = 0
  let at = 0
  for (let street = 0; street < streetCount; street++) {
    numbers.streets[street] = entry += reader.unsigned()
    const end = at + reader.unsigned()
    for (let value = 0; at < end; at++) {
      const step = reader.unsigned()
      numbers.values[at] = value += step >>> 1
      if (step & 1) numbers.suffixes[at] = reader.unsigned()
      numbers.longitudes[at] = longitude += reader.signed()
      numbers.latitudes[at] = latitude += reader.signed()
    }
    numbers.first[street + 1] = at
  }
  return numbers
}
