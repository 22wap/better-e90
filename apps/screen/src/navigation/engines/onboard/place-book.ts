import { metresBetween } from '../../geometry'
import type { Place, Point } from '../../types'
import {
  ByteReader,
  isInArea,
  NUMBER_SCALE,
  readNumbers,
  STREET,
  TOWN,
  unpackLatitude,
  unpackLongitude,
  type Numbers,
  type PlaceIndex,
  type Town,
} from './format'
import { readQuery, sameSuffix, type HouseNumber, type Query, type Token } from './query'
import { nearlySame, wordsOf } from './text'

const KEPT = 8
/** Looked at once ranked: many have the same name, or not the number asked for. */
const CANDIDATES = 40
/** Streets whose numbers are read, at most. */
const NUMBERED = 16
/** Blocks of house numbers kept in memory, about 100 kB each. */
const BLOCKS_KEPT = 16

/** How well a word answers. A whole word is worth 1. */
const OTHER_WORD = 0.97
const PREFIX = { typing: [0.75, 0.2], done: [0.55, 0.3] } as const
const MISSPELT = 0.55
const BADLY_MISSPELT = 0.4

/** What moves a rank away from the share of the text that was found, 0..1. */
const WHOLE_NAME = 0.04
const REST_OF_NAME = 0.3
const IN_TOWN = 0.06
const REST_OF_TOWN = 0.08
/** At 1000 km. */
const DISTANCE = 0.3
const FAME = 0.3
const LOST_WORD = 0.35
/** `rue de paris clichy` is not a `rue de Clichy` in Paris. */
const MIXED_UP = 0.1
/** Of what is asked: a lost word must not be the one that matters, unless it is a town or a kind of street, often mistaken. */
const LOST_SHARE = 0.3
const NO_SUCH_NUMBER = 0.2
const NO_SUCH_SUFFIX = 0.06
/** A place partly found by its kind: `hôpital necker`. */
const KIND_COVER = 0.6
const SHORTEST_QUERY = 2
/** Of a quality kept on one byte. */
const ROUNDING = 1 / 255

/** Below, a wider search is worth a try. */
const SURE = 0.75
const UNKNOWN_WEIGHT = 150

/** Metres. */
const SAME_PLACE = 400
const AT_THE_DOOR = 35
const NEAR_PLACE = 120
const NEAR_ADDRESS = 80
const NEAR_STREET = 400
/** 0..255: from there, a place gives its name to what is around. */
const FAMOUS = 140

/** One bit each. Nobody types that many. */
const MOST_WORDS = 16

type Candidate = { entry: number; rank: number; share: number; lost: number; numbered: boolean }
export type Findings = {
  places: Place[]
  /** The first one is what was asked for, as far as one can tell. */
  sure: boolean
}
export type ReadNumbers = (start: number, size: number) => Promise<Uint8Array>

/** All the towns, streets, house numbers and known places of the area. */
export class PlaceBook {
  private readonly words: string[]
  private readonly wordNames: ByteReader
  /** The words of each town and kind, as places in `words`. */
  private readonly towns: { words: number[]; weight: number }[]
  private readonly kinds: number[][]
  private readonly townWords: Set<number>
  private readonly blocks = new Map<number, Promise<Numbers>>()

  constructor(
    private readonly index: PlaceIndex,
    private readonly read: ReadNumbers,
  ) {
    this.words = new TextDecoder().decode(index.wordText).split('\n')
    this.wordNames = new ByteReader(index.wordNames)
    const find = (texts: string[]) => texts.flatMap(wordsOf).map(word => this.findWord(word))
    this.towns = index.towns.map(({ name, also }) => ({
      words: find([name, ...also]),
      weight: find([name]).reduce((sum, word) => sum + index.wordWeight[word]!, 0),
    }))
    this.townWords = new Set(this.towns.flatMap(({ words }) => words))
    this.kinds = index.kinds.map(({ label, also }) => find([label ?? '', ...also]))
  }

  async find(text: string, near: Point | null): Promise<Findings> {
    const query = readQuery(text)
    if (text.trim().length < SHORTEST_QUERY || query.tokens.every(token => token.number)) return { places: [], sure: false }
    let candidates = this.rank(query, near, false)
    if (!candidates.length) candidates = this.rank(query, near, true)
    const found = await this.withNumbers(candidates, query.number)
    const [best] = found
    return { places: found.map(({ place }) => place), sure: !!best && best.share >= SURE && !best.lost && !this.isGuess(best.entry, query) }
  }

  /** null: nothing known around. */
  async describe(point: Point): Promise<Place | null> {
    if (!isInArea(point)) return null
    const [longitude, latitude] = point
    const address = await this.nearestAddress(point)
    const famous = this.nearestFamous(point)
    const at = (name: string, detail: string | null) => ({ name, detail, longitude, latitude })
    if (famous && (!address || address.metres > Math.min(famous.metres, AT_THE_DOOR)))
      return at(this.nameOf(famous.entry), this.townOf(famous.entry))
    if (!address || address.metres > NEAR_STREET) return null
    return at(address.metres <= NEAR_ADDRESS ? address.name : this.nameOf(address.entry), this.townOf(address.entry))
  }

  /** The best entries, best first. `widely`: with mistakes in any word, or one word that leads nowhere. */
  private rank({ tokens, number }: Query, near: Point | null, widely: boolean): Candidate[] {
    const { nameWeight, nameEntry, wordWeight, wordShare, entryTown, entryKind, entryFame, towns } = this.index
    const nameCount = nameWeight.length
    /** One bit per word asked. */
    const inNames = new Uint16Array(nameCount)
    const covered = new Uint16Array(nameCount)
    const matches = tokens.slice(0, MOST_WORDS).map((token, at) => {
      const found = this.matchWords(token, widely)
      return {
        token,
        weight: this.weightOf(found),
        mistakable: [...found].some(
          ([word, quality]) => quality >= OTHER_WORD && (wordShare[word]! < wordWeight[word]! || this.townWords.has(word)),
        ),
        names: this.matchNames(found, 1 << at, inNames, covered),
        towns: this.towns.map(({ words }, town) => (token.town ? Number(isPostcodeOf(token, towns[town]!)) : bestOf(words, found))),
        townWeights: this.towns.map(({ words }) => wordWeight[words.find(word => found.has(word)) ?? -1] ?? 0),
        kinds: this.kinds.map(words => bestOf(words, found)),
      }
    })
    const total = matches.reduce((sum, { token, weight }) => sum + (token.number ? 0 : weight), 0)
    const onlyTown = tokens.every(token => token.town)
    const precise = tokens.some(token => token.town)
    const ofKind = this.kinds.map((_, kind) => matches.some(({ token, kinds }) => !token.number && kinds[kind]! > 0))
    const anyKind = ofKind.includes(true)
    /** Words that only a name can have. */
    const inNameOnly = matches.reduce(
      (bits, { token, towns, kinds }, at) =>
        token.number || towns.some(answer => answer > 0) || kinds.some(answer => answer > 0) ? bits : bits | (1 << at),
      0,
    )

    const numberBit = matches.reduce((bits, { token }, at) => (token.number ? 1 << at : bits), 0)

    const best: Candidate[] = []
    let worst = -Infinity
    for (let name = 0; name < nameCount; name++) {
      const inName = inNames[name]!
      if (!inName && !anyKind && !onlyTown) continue
      const nowhere = inNameOnly & ~inName
      if (nowhere && (!widely || nowhere & (nowhere - 1))) continue
      const nameCover = Math.min(1, covered[name]! / nameWeight[name]!)

      for (let entry = nameEntry[name]!; entry < nameEntry[name + 1]!; entry++) {
        const kind = entryKind[entry]!
        if (onlyTown ? kind !== TOWN : !inName && !ofKind[kind]) continue
        const town = entryTown[entry]!
        let share = 0
        let lost = 0
        let misled = false
        let numbered = number !== null
        let byKind = false
        let named = false
        let onlyInName = 0
        let onlyInTown = 0
        let townCovered = 0
        for (let at = 0; at < matches.length; at++) {
          const match = matches[at]!
          const answerOfName = match.names[name]! / 255
          if (match.token.number) {
            numbered = !answerOfName
            continue
          }
          const answerOfTown = match.towns[town]!
          const answerOfKind = match.kinds[kind]!
          const answer = Math.max(answerOfName, answerOfTown, answerOfKind)
          if (!answer) {
            lost++
            misled = !match.mistakable && match.weight > LOST_SHARE * total
            continue
          }
          share += match.weight * answer
          if (answerOfKind && answerOfKind >= answerOfName) byKind = true
          else if (answerOfName && answerOfName + ROUNDING >= answerOfTown) {
            named = true
            if (!answerOfTown) onlyInName |= 1 << at
          } else if (!match.token.town) {
            onlyInTown |= 1 << at
            townCovered += match.townWeights[town]!
          }
        }
        if (lost && (!widely || lost > 1 || misled)) continue
        if (!inName && !byKind && !onlyTown) continue
        share /= total
        // `paris 15`, `pharmacie`, `gare versailles`: all there is to know.
        const whole = (kind === TOWN && precise) || (byKind && !named)
        const cover = whole ? 1 : byKind ? Math.max(KIND_COVER, nameCover) : nameCover
        let rank = share - REST_OF_NAME * (1 - cover) - LOST_WORD * lost + (FAME * entryFame[entry]!) / 255
        if (onlyInTown && isMixedUp(onlyInName, onlyInTown, numbered ? numberBit : 0)) rank -= MIXED_UP
        if (onlyInTown) rank -= IN_TOWN + REST_OF_TOWN * (1 - Math.min(1, townCovered / this.towns[town]!.weight))
        else if (cover === 1) rank += WHOLE_NAME
        if (rank <= worst) continue
        if (near) rank -= (DISTANCE * Math.log10(1 + metresBetween(near, this.pointOf(entry)) / 1000)) / 3
        if (rank <= worst) continue
        let place = best.length
        while (place > 0 && best[place - 1]!.rank < rank) place--
        best.splice(place, 0, { entry, rank, share, lost, numbered })
        if (best.length > CANDIDATES) best.pop()
        if (best.length === CANDIDATES) worst = best[CANDIDATES - 1]!.rank
      }
    }
    return best
  }

  /** Words of the index that a token may mean, and how well. */
  private matchWords(token: Token, widely: boolean) {
    const found = new Map<number, number>()
    if (token.town) return found
    const { words } = this
    const add = (word: number, quality: number) => word >= 0 && quality > (found.get(word) ?? 0) && found.set(word, quality)
    add(this.findWord(token.text), 1)
    for (const other of token.others) add(this.findWord(other), OTHER_WORD)
    if (token.number) return found
    if (token.typing || token.text.length === 1 || !found.size || widely) {
      const [least, more] = token.typing ? PREFIX.typing : PREFIX.done
      for (let word = this.firstFrom(token.text); words[word]?.startsWith(token.text); word++)
        add(word, words[word] === token.text ? 1 : least + (more * token.text.length) / words[word]!.length)
    }
    if (!found.size || widely) for (let word = 0; word < words.length; word++) add(word, misspelling(token, words[word]!, widely))
    return found
  }

  /** What a token is worth: as much as the word it is, or as the rarest it may be. */
  private weightOf(found: Map<number, number>) {
    let weight = 0
    let exact = 0
    for (const [word, quality] of found) {
      weight = Math.max(weight, this.index.wordWeight[word]!)
      if (quality >= OTHER_WORD) exact = Math.max(exact, this.index.wordWeight[word]!)
    }
    return exact || weight || UNKNOWN_WEIGHT
  }

  /** How well each name answers with its best word, 0..255. Notes which names do, and how much of them it covers. */
  private matchNames(found: Map<number, number>, bit: number, inNames: Uint16Array, covered: Uint16Array) {
    const { wordStart, wordShare } = this.index
    const names = new Uint8Array(inNames.length)
    // Best words first: the others have nothing to add.
    for (const [word, quality] of [...found].sort(([, a], [, b]) => b - a)) {
      const answer = Math.round(quality * 255)
      this.wordNames.at = wordStart[word]!
      for (let name = 0; this.wordNames.at < wordStart[word + 1]!;) {
        const step = this.wordNames.unsigned()
        name += step >>> 1
        if (names[name]) continue
        names[name] = answer
        inNames[name]! |= bit
        covered[name]! += step & 1 ? wordShare[word]! >> 1 : wordShare[word]!
      }
    }
    return names
  }

  /** Puts the house number on the streets that have it, and drops what says the same thing twice. */
  private async withNumbers(candidates: Candidate[], number: HouseNumber | null) {
    let left = NUMBERED
    const found = await Promise.all(
      candidates.map(async candidate => {
        const { entry } = candidate
        const [longitude, latitude] = this.pointOf(entry)
        const place = { name: this.nameOf(entry), detail: this.detailOf(entry), longitude, latitude }
        if (!number || !candidate.numbered) return { ...candidate, place }
        const house = this.index.entryKind[entry] === STREET && left-- > 0 ? await this.findNumber(entry, number) : undefined
        if (!house) return { ...candidate, rank: candidate.rank - NO_SUCH_NUMBER, place }
        const rank = candidate.rank - (house.exact ? 0 : house.label ? NO_SUCH_SUFFIX : NO_SUCH_NUMBER)
        const name = house.label ? `${house.label} ${place.name}` : place.name
        return { ...candidate, rank, place: { ...place, name, longitude: house.longitude, latitude: house.latitude } }
      }),
    )
    const distinct: typeof found = []
    for (const next of found.sort((a, b) => b.rank - a.rank)) {
      if (!distinct.some(other => isSame(next.place, other.place))) distinct.push(next)
      if (distinct.length === KEPT) break
    }
    return distinct
  }

  /** The house, or its closest neighbour without a label. */
  private async findNumber(entry: number, { value, suffix }: HouseNumber) {
    const numbers = await this.numbersOf(this.index.entryTown[entry]!)
    const street = numbers.streets.indexOf(entry)
    if (street < 0) return undefined
    let house = -1
    let exact = false
    let neighbour = numbers.first[street]!
    for (let at = neighbour; at < numbers.first[street + 1]! && !exact; at++) {
      if (Math.abs(numbers.values[at]! - value) < Math.abs(numbers.values[neighbour]! - value)) neighbour = at
      if (numbers.values[at] !== value) continue
      exact = sameSuffix(suffix ?? '', this.index.suffixes[numbers.suffixes[at]!]!)
      if (exact || house < 0) house = at
    }
    const at = house < 0 ? neighbour : house
    return {
      exact,
      label: house < 0 ? null : this.numberLabel(numbers, house),
      longitude: numbers.longitudes[at]! / NUMBER_SCALE,
      latitude: numbers.latitudes[at]! / NUMBER_SCALE,
    }
  }

  private numberLabel(numbers: Numbers, at: number) {
    return `${numbers.values[at]} ${this.index.suffixes[numbers.suffixes[at]!]}`.trim()
  }

  private numbersOf(town: number) {
    const [start, size] = this.index.towns[town]!.numbers
    const block = this.blocks.get(town) ?? this.read(start, size).then(readNumbers)
    this.blocks.delete(town)
    this.blocks.set(town, block)
    block.catch(() => this.blocks.delete(town))
    if (this.blocks.size > BLOCKS_KEPT) this.blocks.delete(this.blocks.keys().next().value!)
    return block
  }

  private async nearestAddress(point: Point) {
    const [longitude, latitude] = point
    const reach = NEAR_STREET / 70_000
    const around = this.index.towns.flatMap(({ box: [west, south, east, north] }, town) =>
      longitude > west - reach && longitude < east + reach && latitude > south - reach && latitude < north + reach ? [town] : [],
    )
    const x = longitude * NUMBER_SCALE
    const y = latitude * NUMBER_SCALE
    const narrowing = Math.cos((latitude * Math.PI) / 180)
    let nearest: { numbers: Numbers; at: number } | undefined
    let least = Infinity
    for (const numbers of await Promise.all(around.map(town => this.numbersOf(town)))) {
      for (let at = 0; at < numbers.values.length; at++) {
        const across = (numbers.longitudes[at]! - x) * narrowing
        const along = numbers.latitudes[at]! - y
        const square = across * across + along * along
        if (square >= least) continue
        least = square
        nearest = { numbers, at }
      }
    }
    if (!nearest) return null
    const { numbers, at } = nearest
    const entry = numbers.streets[numbers.first.findLastIndex(first => first <= at)]!
    const metres = metresBetween(point, [numbers.longitudes[at]! / NUMBER_SCALE, numbers.latitudes[at]! / NUMBER_SCALE])
    return { entry, metres, name: `${this.numberLabel(numbers, at)} ${this.nameOf(entry)}` }
  }

  private nearestFamous(point: Point) {
    const { entryKind, entryFame } = this.index
    let nearest: { entry: number; metres: number } | null = null
    for (let entry = 0; entry < entryKind.length; entry++) {
      if (entryFame[entry]! < FAMOUS || entryKind[entry]! <= TOWN) continue
      const metres = metresBetween(point, this.pointOf(entry))
      if (metres < (nearest?.metres ?? NEAR_PLACE)) nearest = { entry, metres }
    }
    return nearest
  }

  /** `victor hugo` is a street among many other things, unlike `rue victor hugo`. So is the `hôtel de Marseille` for `marseille`. */
  private isGuess(entry: number, { tokens }: Query) {
    const kind = this.index.entryKind[entry]!
    if (kind === TOWN || (kind !== STREET && tokens.length > 1)) return false
    const [first] = wordsOf(this.nameOf(entry))
    const label = wordsOf(this.index.kinds[kind]!.label ?? '')
    return !tokens.some(({ text, others }) => [first, ...label].some(word => word === text || others.includes(word!)))
  }

  private pointOf(entry: number): Point {
    return [unpackLongitude(this.index.entryLongitude[entry]!), unpackLatitude(this.index.entryLatitude[entry]!)]
  }

  private nameOf(entry: number) {
    const { nameEntry, nameStart, nameText } = this.index
    let low = 0
    let high = nameEntry.length - 1
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (nameEntry[middle]! <= entry) low = middle
      else high = middle
    }
    return new TextDecoder().decode(nameText.subarray(nameStart[low], nameStart[low + 1]))
  }

  private townOf(entry: number) {
    const { postcode, name } = this.index.towns[this.index.entryTown[entry]!]!
    return `${postcode} ${name}`
  }

  private detailOf(entry: number) {
    const { label } = this.index.kinds[this.index.entryKind[entry]!]!
    return label ? `${label} · ${this.townOf(entry)}` : this.townOf(entry)
  }

  private firstFrom(text: string) {
    let low = 0
    let high = this.words.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (this.words[middle]! < text) low = middle + 1
      else high = middle
    }
    return low
  }

  private findWord(word: string) {
    const at = this.firstFrom(word)
    return this.words[at] === word ? at : -1
  }
}

const isSame = (place: Place, other: Place) =>
  place.name === other.name &&
  (place.detail === other.detail || metresBetween([place.longitude, place.latitude], [other.longitude, other.latitude]) < SAME_PLACE)

const bestOf = (words: number[], found: Map<number, number>) => {
  let best = 0
  for (const word of words) best = Math.max(best, found.get(word) ?? 0)
  return best
}

const isPostcodeOf = ({ text }: Token, { postcode, also }: Town) => postcode.startsWith(text) || also.includes(text)

const firstBit = (bits: number) => bits & -bits

/** Whether the words of the name, one bit each, are mingled with those of the town, or stand on both sides of the house number. */
const isMixedUp = (name: number, town: number, number: number) =>
  (name > firstBit(town) && town > firstBit(name)) || (number > 0 && name > number && firstBit(name) < number)

/** Very short words are too close to each other, and nobody gets the first letter and another one wrong. */
function misspelling({ text, typing }: Token, word: string, widely: boolean) {
  if (text.length < (widely ? 3 : 4) || text.length > word.length + 2 || (!typing && word.length > text.length + 2) || text < 'a') return 0
  const sameStart = text.charCodeAt(0) === word.charCodeAt(0)
  if (!sameStart && text[1] !== word[1] && text[1] !== word[0] && text[0] !== word[1]) return 0
  if (nearlySame(text, word, typing, 1)) return MISSPELT
  return widely && sameStart && text.length >= 6 && nearlySame(text, word, typing, 2) ? BADLY_MISSPELT : 0
}
