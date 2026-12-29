import { metresBetween } from '../../geometry'
import type { Place, Point } from '../../types'
import { ByteReader, isInArea, NUMBER_SCALE, readNumbers, STREET, TOWN, unpackLatitude, unpackLongitude, type Numbers, type PlaceIndex } from './format'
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
const SHORTEST_MISSPELT = 4

/** What moves a rank away from the share of the text that was found, 0..1. */
const REST_OF_NAME = 0.3
const REST_OF_TOWN = 0.08
/** At 1000 km. */
const DISTANCE = 0.3
const FAME = 0.25
const LOST_WORD = 0.35
/** A lost word must not be the one that matters. */
const LOST_SHARE = 0.42
const NO_SUCH_NUMBER = 0.2
const NO_SUCH_SUFFIX = 0.02
/** A place found by its kind alone: `pharmacie`. */
const KIND_COVER = 0.6

/** Below, a wider search is worth a try. */
const SURE = 0.75
const UNKNOWN_WEIGHT = 150

/** Metres. */
const SAME_PLACE = 400
const AT_THE_DOOR = 35
const NEAR_PLACE = 120
const NEAR_ADDRESS = 80
const NEAR_STREET = 400
const FAMOUS = 140

type Closeness = 'usual' | 'loose'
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
  private readonly towns: { words: string[]; weights: number[]; weight: number }[]
  private readonly kinds: string[][]
  private readonly blocks = new Map<number, Promise<Numbers>>()

  constructor(
    private readonly index: PlaceIndex,
    private readonly read: ReadNumbers,
  ) {
    this.words = new TextDecoder().decode(index.wordText).split('\n')
    this.wordNames = new ByteReader(index.wordNames)
    const weightOf = (word: string) => index.wordWeight[this.findWord(word)] ?? UNKNOWN_WEIGHT
    this.towns = index.towns.map(({ name, also }) => {
      const words = wordsOf(name)
      const weights = words.map(weightOf)
      return { words: [...words, ...also.flatMap(wordsOf)], weights, weight: weights.reduce((sum, weight) => sum + weight, 0) }
    })
    this.kinds = index.kinds.map(({ label, also }) => [label ?? '', ...also].flatMap(wordsOf))
  }

  async find(text: string, near: Point | null): Promise<Findings> {
    const query = readQuery(text)
    if (!query.tokens.some(token => !token.number)) return { places: [], sure: false }
    let candidates = this.rank(query, near, 'usual', 0)
    if (!candidates.length) candidates = this.rank(query, near, 'loose', 0)
    if (!candidates.length && query.tokens.length > 1) candidates = this.rank(query, near, 'loose', 1)
    const found = await this.withNumbers(candidates, query.number)
    const [best] = found
    return { places: found.map(({ place }) => place), sure: !!best && best.share >= SURE && !best.lost && !this.isGuess(best.entry, query) }
  }

  /** null: nothing known around. */
  async describe(point: Point): Promise<Place | null> {
    if (!isInArea(point)) return null
    const [longitude, latitude] = point
    const address = await this.nearestAddress(point)
    const place = address && address.metres <= AT_THE_DOOR ? null : this.nearestFamous(point)
    const at = (name: string, detail: string | null) => ({ name, detail, longitude, latitude })
    if (place) return at(this.nameOf(place), this.townOf(place))
    if (!address || address.metres > NEAR_STREET) return null
    return at(address.metres <= NEAR_ADDRESS ? address.name : this.nameOf(address.entry), this.townOf(address.entry))
  }

  /** The best entries, best first. `missing`: how many words may lead nowhere. */
  private rank({ tokens }: Query, near: Point | null, closeness: Closeness, missing: number): Candidate[] {
    const { index } = this
    const nameCount = index.nameWeight.length
    const matches = tokens.map(token => {
      const found = this.matchWords(token, closeness)
      const exact = [...found.keys()].filter(word => found.get(word)! >= OTHER_WORD)
      const heaviest = Math.max(0, ...(exact.length ? exact : [...found.keys()]).map(word => index.wordWeight[word]!))
      const near = found.size > 0 && !exact.length
      return { token, ...this.matchNames(found), ...this.matchTowns(token, closeness, near), kinds: this.matchKinds(token), weight: heaviest || UNKNOWN_WEIGHT }
    })
    const total = matches.reduce((sum, { token, weight }) => sum + (token.number ? 0 : weight), 0)
    const anyKind = matches.some(({ kinds }) => kinds.some(share => share > 0))
    const onlyTown = tokens.every(token => token.town)

    const best: Candidate[] = []
    let worst = -Infinity
    for (let name = 0; name < nameCount; name++) {
      let inName = false
      let nowhere = 0
      let covered = 0
      for (const { token, names, weights, somewhere } of matches) {
        if (names[name]) {
          inName = true
          covered += weights[name]!
        } else if (!somewhere && !token.number) nowhere++
      }
      if (nowhere > missing || !(inName || anyKind || onlyTown)) continue
      const nameCover = Math.min(1, covered / index.nameWeight[name]!)

      for (let entry = index.nameEntry[name]!; entry < index.nameEntry[name + 1]!; entry++) {
        const town = index.entryTown[entry]!
        const kind = index.entryKind[entry]!
        if (onlyTown && kind !== TOWN) continue
        let share = 0
        let lost = 0
        let lostWeight = 0
        let numbered = false
        let byKind = false
        let townWords = false
        let townCovered = 0
        for (const { token, names, towns, townWeights, kinds, weight } of matches) {
          const inThisName = names[name]! / 255
          if (token.number) {
            numbered = !inThisName
            continue
          }
          const inTown = towns[town]!
          const inKind = kinds[kind]!
          const answer = Math.max(inThisName, inTown, inKind)
          if (!answer) {
            lost++
            lostWeight += weight
            continue
          }
          share += weight * answer
          if (inKind && inKind >= inThisName) byKind = true
          else if (inTown > inThisName && !token.town) {
            townWords = true
            townCovered += townWeights[town]!
          }
        }
        if (lost > missing || lostWeight > LOST_SHARE * total || !(inName || byKind || onlyTown)) continue
        share /= total
        const cover = onlyTown ? 1 : byKind ? Math.max(KIND_COVER, nameCover) : nameCover
        const restOfTown = townWords ? 1 - Math.min(1, townCovered / this.towns[town]!.weight) : 0
        const kilometres = near ? metresBetween(near, this.pointOf(entry)) / 1000 : 0
        const rank =
          share -
          REST_OF_NAME * (1 - cover) -
          REST_OF_TOWN * restOfTown -
          (DISTANCE * Math.log10(1 + kilometres)) / 3 -
          LOST_WORD * lost +
          (FAME * index.entryFame[entry]!) / 255
        if (rank <= worst) continue
        let at = best.length
        while (at > 0 && best[at - 1]!.rank < rank) at--
        best.splice(at, 0, { entry, rank, share, lost, numbered })
        if (best.length > CANDIDATES) best.pop()
        if (best.length === CANDIDATES) worst = best[CANDIDATES - 1]!.rank
      }
    }
    return best
  }

  /** Words of the index that a token may mean, and how well. */
  private matchWords(token: Token, closeness: Closeness) {
    const found = new Map<number, number>()
    if (token.town) return found
    const { words } = this
    const add = (word: number, quality: number) => word >= 0 && quality > (found.get(word) ?? 0) && found.set(word, quality)
    add(this.findWord(token.text), 1)
    for (const other of token.others) add(this.findWord(other), OTHER_WORD)
    if (token.number) return found
    if (token.typing || token.text.length === 1 || !found.size || closeness === 'loose') {
      const [least, more] = token.typing ? PREFIX.typing : PREFIX.done
      for (let word = this.firstFrom(token.text); words[word]?.startsWith(token.text); word++)
        add(word, words[word] === token.text ? 1 : least + (more * token.text.length) / words[word]!.length)
    }
    if (canBeMisspelt(token) && (!found.size || closeness === 'loose'))
      for (let word = 0; word < words.length; word++) if (nearlySame(token.text, words[word]!, token.typing)) add(word, MISSPELT)
    return found
  }

  /** For each name: how well its best word answers (0..255), and the weight of that word. */
  private matchNames(found: Map<number, number>) {
    const { wordStart, wordWeight, nameWeight } = this.index
    const names = new Uint8Array(nameWeight.length)
    const weights = new Uint8Array(nameWeight.length)
    for (const [word, quality] of found) {
      const answer = Math.round(quality * 255)
      const weight = wordWeight[word]!
      this.wordNames.at = wordStart[word]!
      for (let name = 0; this.wordNames.at < wordStart[word + 1]!; ) {
        name += this.wordNames.unsigned()
        if (names[name]! >= answer) continue
        names[name] = answer
        weights[name] = weight
      }
    }
    return { names, weights }
  }

  private matchTowns(token: Token, closeness: Closeness, unknown: boolean) {
    const towns = new Float32Array(this.towns.length)
    const townWeights = new Uint8Array(this.towns.length)
    let somewhere = false
    if (!token.number)
      this.towns.forEach(({ words, weights }, town) => {
        const { postcode, also } = this.index.towns[town]!
        if (token.town) {
          if (postcode.startsWith(token.text) || also.includes(token.text)) towns[town] = 1
        } else
          words.forEach((word, at) => {
            const quality = this.closenessOf(token, word, closeness === 'loose' || unknown)
            if (quality <= towns[town]!) return
            towns[town] = quality
            townWeights[town] = weights[at] ?? 0
          })
        somewhere ||= towns[town]! > 0
      })
    return { towns, townWeights, somewhere: somewhere || this.matchKinds(token).some(share => share > 0) }
  }

  private matchKinds(token: Token) {
    return this.kinds.map(words => (token.town || token.number ? 0 : Math.max(0, ...words.map(word => this.closenessOf(token, word, false)))))
  }

  private closenessOf(token: Token, word: string, loose: boolean) {
    if (word === token.text) return 1
    if (token.others.includes(word)) return OTHER_WORD
    if ((token.typing || loose) && word.startsWith(token.text)) {
      const [least, more] = token.typing ? PREFIX.typing : PREFIX.done
      return least + (more * token.text.length) / word.length
    }
    return loose && canBeMisspelt(token) && nearlySame(token.text, word, token.typing) ? MISSPELT : 0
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
    let nearest: number | null = null
    let least = NEAR_PLACE
    for (let entry = 0; entry < entryKind.length; entry++) {
      if (entryFame[entry]! < FAMOUS || entryKind[entry]! <= TOWN) continue
      const metres = metresBetween(point, this.pointOf(entry))
      if (metres >= least) continue
      least = metres
      nearest = entry
    }
    return nearest
  }

  /** `victor hugo` is a street among many other things, unlike `rue victor hugo`. */
  private isGuess(entry: number, { tokens }: Query) {
    const [type] = wordsOf(this.nameOf(entry))
    return this.index.entryKind[entry] === STREET && !tokens.some(({ text, others }) => text === type || others.includes(type!))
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

const canBeMisspelt = ({ text }: Token) => text.length >= SHORTEST_MISSPELT && !/\d/.test(text)
