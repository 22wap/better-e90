import { fullWords, isSilent, plain } from './text'

export type Token = {
  text: string
  /** Other ways to write it, whole words only. */
  others: string[]
  /** Maybe not finished yet: the beginning of a longer word. */
  typing: boolean
  /** A postcode, its beginning or a district of Paris: only a town can answer. */
  town: boolean
  /** It may be the house number, unless the name of the street has it. */
  number: boolean
}
export type HouseNumber = { value: number; suffix: string | null }
export type Query = { tokens: Token[]; number: HouseNumber | null }

const HOUSE_NUMBER = /(?<![a-z0-9])(\d{1,4})(?:\s*(bis|ter|quater|quinquies|[a-df-h])|([tq]))?(?![a-z0-9'’])/g
/** `75`, `932`: a postcode being typed, when it comes last. */
const POSTCODE_START = /^(75|77|78|91|92|93|94|95)\d{0,3}$/
const SHORT_SUFFIXES: Record<string, string> = { b: 'bis', t: 'ter', q: 'quater' }
const NUMBERS = 'deux trois quatre cinq six sept huit neuf dix onze douze'.split(' ')
const ROMANS = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii'.split(' ')
/** Old and new spellings, both alive in names. */
const SPELLINGS: Record<string, string[]> = { ile: ['isle'], isle: ['ile'] }
/** Shorter is left to chance. */
const SHORTEST_UNGLUED = 4

/** `4` is written `quatre` or `IV` as well. */
function otherNumbers(word: string) {
  const spelled = NUMBERS.indexOf(word)
  if (spelled >= 0) return [String(spelled + 2)]
  const value = Number(word)
  return [NUMBERS[value - 2], ROMANS[value - 1]].filter(other => other !== undefined)
}

export const sameSuffix = (asked: string, known: string) => (SHORT_SUFFIXES[asked] ?? asked) === (SHORT_SUFFIXES[known] ?? known)

export function readQuery(text: string): Query {
  const asked = plain(text)
  const spans = [...asked.matchAll(/[a-z0-9]+/g)].map(match => ({ word: match[0], at: match.index }))
  const isLast = ({ word, at }: { word: string; at: number }) => at + word.length === asked.trimEnd().length
  const isDistrict = (span: { word: string; at: number }) =>
    isLast(span) && /paris\s+$/.test(asked.slice(0, span.at)) && Number(span.word) <= 20
  const endsAsPostcode = (span: { word: string; at: number }) => span.at > 0 && isLast(span) && POSTCODE_START.test(span.word)

  const house = [...asked.matchAll(HOUSE_NUMBER)].find(match => {
    const span = { word: match[0], at: match.index }
    return !isDistrict(span) && !endsAsPostcode(span)
  })
  const houseEnd = house ? house.index + house[0].length : 0

  const tokens: Token[] = []
  spans.forEach(({ word, at }, index) => {
    const typing = at + word.length === asked.length
    const token = { text: word, others: [] as string[], typing, town: false, number: false }
    if (house && at >= house.index && at < houseEnd) {
      // `8 rue du 8 mai`: the second one belongs to the name.
      const again = spans.some(other => other.at >= houseEnd && other.word === house[1])
      if (at === house.index && !again)
        tokens.push({ ...token, text: house[1]!, others: otherNumbers(house[1]!), typing: false, number: true })
      return
    }
    if (/^\d+$/.test(word)) {
      if (isDistrict({ word, at })) return void tokens.push({ ...token, text: `${word}e`, typing: false, town: true })
      if (word.length === 5 || endsAsPostcode({ word, at })) return void tokens.push({ ...token, town: true })
      return void tokens.push({ ...token, others: otherNumbers(word) })
    }
    const isFirst = !tokens.some(other => !other.number)
    const full = isFirst && word === 'r' ? ['rue'] : fullWords(word)
    if (full.length > 1) return void tokens.push(...full.map(part => ({ ...token, text: part, typing: false })))
    const glued = [spans[index - 1], spans[index]].map((left, side) => left && `${left.word}${spans[index + side]?.word ?? ''}`)
    const unglued = word.replace(/^(la|le|l|d)/, '')
    // An abbreviation, or the beginning of something else.
    if (!typing) token.text = full[0]!
    token.others = [
      ...(typing && full[0] !== word ? full : []),
      ...glued.filter(other => other !== undefined && other !== word && !/\d/.test(other)),
      ...(unglued !== word && unglued.length >= SHORTEST_UNGLUED ? [unglued] : []),
      ...otherNumbers(word),
      ...(SPELLINGS[word] ?? []),
    ] as string[]
    // `1er` is not the beginning of anything.
    if (/^\d/.test(word)) Object.assign(token, { text: full[0], others: [], typing: false })
    tokens.push(token)
  })
  const told = tokens.filter(token => !isSilent(token.text))
  // `la` alone may become `la défense`.
  const kept = told.some(token => !token.number) ? told : tokens
  return { tokens: kept, number: house ? { value: Number(house[1]), suffix: house[2] ?? house[3] ?? null } : null }
}
