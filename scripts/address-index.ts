import {
  ByteWriter,
  NUMBER_SCALE,
  packLatitude,
  packLongitude,
  TOWN,
  writeIndex,
  writeNumbers,
  type Kind,
  type Town,
} from '../apps/screen/src/navigation/engines/onboard/format'
import { telling, wordsOf } from '../apps/screen/src/navigation/engines/onboard/text'
import { TYPE_WORDS } from './place-kinds'

/** Share of its weight that a word like `gare` keeps in a name, or the end of the name of a town. */
const TYPE_WEIGHT = 0.3

export type House = { value: number; suffix: string; longitude: number; latitude: number }
export type Street = { key: string; part: Part; houses: House[] }
/** A town, or what one of its postcodes covers. */
export type Part = { name: string; postcode: string; also: string[]; insee: string; size: number; streets: Map<string, Street>; id: number }
export type Entry = {
  name: string
  nicknames: string[]
  part: Part
  longitude: number
  latitude: number
  kind: number
  fame: number
  street?: Street
}

/** The two files of the address book: see `format.ts`. */
export function buildIndex(entries: Entry[], parts: Part[], kinds: Kind[]) {
  const names = [...Map.groupBy(entries, entry => entry.name)].sort(([a], [b]) => (a < b ? -1 : 1))
  const ordered = names.flatMap(([, same]) => same)

  const namesOfWord = new Map<string, { name: number; nickname: boolean }[]>()
  const wordsOfName = names.map(([name, same], id) => {
    const own = new Set(telling(wordsOf(name)))
    // `Police nationale` is a hundred places: what one of them is called too says nothing of the others.
    const nicknames = same[0]!.nicknames.filter(nickname => same.every(entry => entry.nicknames.includes(nickname)))
    for (const word of new Set([...own, ...nicknames.flatMap(nickname => telling(wordsOf(nickname)))])) {
      const known = namesOfWord.get(word)
      const place = { name: id, nickname: !own.has(word) }
      if (known) known.push(place)
      else namesOfWord.set(word, [place])
    }
    return own
  })
  // Towns and kinds are found through the same words, even when no name has them.
  const others = [...parts.flatMap(({ name, also }) => [name, ...also]), ...kinds.flatMap(({ label, also }) => [label ?? '', ...also])]
  for (const word of others.flatMap(wordsOf)) if (!namesOfWord.has(word)) namesOfWord.set(word, [])
  const words = [...namesOfWord.keys()].sort()
  const weightOf = (word: string) => 14 * Math.log2((1.2 * names.length) / Math.max(1, namesOfWord.get(word)!.length))
  const weights = new Map(words.map(word => [word, Math.min(255, Math.round(weightOf(word)))]))

  const typeWords = new Set([...TYPE_WORDS, ...kinds.flatMap(({ label, also }) => [label ?? '', ...also].flatMap(wordsOf))])
  const shareOf = (word: string) => Math.round(weights.get(word)! * (typeWords.has(word) ? TYPE_WEIGHT : 1))

  const encoder = new TextEncoder()
  const nameTexts = names.map(([name]) => encoder.encode(name))
  const nameStart = new Uint32Array(names.length + 1)
  const nameEntry = new Uint32Array(names.length + 1)
  names.forEach(([, same], at) => {
    nameStart[at + 1] = nameStart[at]! + nameTexts[at]!.length
    nameEntry[at + 1] = nameEntry[at]! + same.length
  })
  const nameText = new Uint8Array(nameStart[names.length]!)
  nameTexts.forEach((text, at) => nameText.set(text, nameStart[at]))

  const postings = new ByteWriter()
  const wordStart = new Uint32Array(words.length + 1)
  words.forEach((word, at) => {
    let before = 0
    for (const { name, nickname } of namesOfWord.get(word)!) {
      postings.unsigned(((name - before) << 1) | (nickname ? 1 : 0))
      before = name
    }
    wordStart[at + 1] = postings.size
  })

  const suffixCounts = new Map<string, number>()
  for (const { street } of ordered)
    for (const { suffix } of street?.houses ?? []) suffixCounts.set(suffix, (suffixCounts.get(suffix) ?? 0) + 1)
  const suffixes = [
    '',
    ...[...suffixCounts]
      .filter(([suffix]) => suffix)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 254)
      .map(([suffix]) => suffix),
  ]

  const housed = Map.groupBy(
    [...ordered.entries()].filter(([, entry]) => entry.street),
    ([, entry]) => entry.part,
  )
  const blocks: Uint8Array[] = []
  let size = 0
  const towns = parts.map((part, id): Town => {
    part.id = id
    const streets = (housed.get(part) ?? []).map(([entry, { street }]) => ({
      entry,
      numbers: street!.houses
        .filter(({ value }) => value > 0)
        .map(({ value, suffix, longitude, latitude }) => ({
          value,
          suffix: Math.max(0, suffixes.indexOf(suffix)),
          longitude: Math.round(longitude * NUMBER_SCALE),
          latitude: Math.round(latitude * NUMBER_SCALE),
        }))
        .sort((a, b) => a.value - b.value || a.suffix - b.suffix),
    }))
    const block = writeNumbers(streets)
    blocks.push(block)
    size += block.length
    const longitudes = streets.flatMap(({ numbers }) => numbers.map(({ longitude }) => longitude / NUMBER_SCALE))
    const latitudes = streets.flatMap(({ numbers }) => numbers.map(({ latitude }) => latitude / NUMBER_SCALE))
    const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b), Infinity)
    const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), -Infinity)
    return {
      name: part.name,
      postcode: part.postcode,
      also: part.also,
      box: longitudes.length ? [least(longitudes), least(latitudes), most(longitudes), most(latitudes)] : [0, 0, 0, 0],
      numbers: [size - block.length, block.length],
    }
  })

  const places = writeIndex({
    towns,
    kinds,
    suffixes,
    nameText,
    nameStart,
    // `Boulogne` is enough for Boulogne-Billancourt, but not for a street.
    nameWeight: Uint16Array.from(wordsOfName, (own, at) => {
      const isTown = names[at]![1].some(({ kind }) => kind === TOWN)
      return [...own].reduce((sum, word, rank) => sum + shareOf(word) * (isTown && rank > 0 ? TYPE_WEIGHT : 1), 0)
    }),
    nameEntry,
    wordText: encoder.encode(words.join('\n')),
    wordWeight: Uint8Array.from(words, word => weights.get(word)!),
    wordShare: Uint8Array.from(words, shareOf),
    wordStart,
    wordNames: postings.done(),
    entryTown: Uint16Array.from(ordered, entry => entry.part.id),
    entryLongitude: Uint16Array.from(ordered, entry => packLongitude(entry.longitude)),
    entryLatitude: Uint16Array.from(ordered, entry => packLatitude(entry.latitude)),
    entryKind: Uint8Array.from(ordered, entry => entry.kind),
    entryFame: Uint8Array.from(ordered, entry => Math.round(entry.fame * 255)),
  })
  const numbers = new Uint8Array(size)
  towns.forEach(({ numbers: [start] }, at) => numbers.set(blocks[at]!, start))
  return { places, numbers, names: names.length, words: words.length }
}
