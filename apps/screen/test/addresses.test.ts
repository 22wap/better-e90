import { describe, expect, test } from 'bun:test'
import { buildIndex, type Entry, type House, type Part } from '../../../scripts/address-index'
import { readIndex, STREET, TOWN } from '../src/navigation/engines/onboard/format'
import { PlaceBook } from '../src/navigation/engines/onboard/place-book'
import { readQuery } from '../src/navigation/engines/onboard/query'
import { wordsOf } from '../src/navigation/engines/onboard/text'
import type { Point } from '../src/navigation/types'

const PARIS: Point = [2.35, 48.85]
const VERSAILLES: Point = [2.13, 48.8]
const CLICHY: Point = [2.3, 48.9]

const part = (name: string, postcode: string, ...also: string[]): Part => ({
  name,
  postcode,
  also,
  insee: postcode,
  size: 0,
  streets: new Map(),
  id: 0,
})
const paris = part('Paris', '75012', '12e')
const versailles = part('Versailles', '78000')
const clichy = part('Clichy', '92110')

const place = (name: string, town: Part, [longitude, latitude]: Point, kind: number, fame: number, ...nicknames: string[]): Entry => ({
  name,
  nicknames,
  part: town,
  longitude,
  latitude,
  kind,
  fame,
})
/** Numbers 1 to 9 a few metres apart, and a 4 bis. */
function street(name: string, town: Part, at: Point): Entry {
  const house = (value: number, suffix = ''): House => ({ value, suffix, longitude: at[0] + value * 1e-4, latitude: at[1] })
  const houses = [...Array.from({ length: 9 }, (_, index) => house(index + 1)), house(4, 'bis')]
  return { ...place(name, town, at, STREET, 0.2), street: { key: name, part: town, houses } }
}

const { places, numbers } = buildIndex(
  [
    place('Versailles', versailles, VERSAILLES, TOWN, 0.9),
    place('Clichy', clichy, CLICHY, TOWN, 0.9),
    street('Rue de la République', paris, PARIS),
    street('Rue de la République', versailles, VERSAILLES),
    street('Avenue du Général Leclerc', versailles, [2.12, 48.79]),
    street('Rue de Paris', clichy, CLICHY),
    street('Rue de Clichy', paris, [2.33, 48.88]),
    street('Rue du 8 Mai 1945', clichy, [2.31, 48.9]),
    place('Gare de Lyon', paris, [2.373, 48.844], 2, 0.9),
    place('Aéroport de Paris-Orly', part('Orly', '94310'), [2.37, 48.73], 3, 0.9, 'ORY'),
    place('Le Lyon', paris, [2.351, 48.851], 3, 0.1),
  ],
  [paris, versailles, clichy],
  [
    { label: null, also: [] },
    { label: null, also: [] },
    { label: 'Gare', also: ['station'] },
    { label: 'Aéroport', also: [] },
  ],
)
const book = new PlaceBook(readIndex(places.buffer), async (start, size) => numbers.subarray(start, start + size))
const first = async (text: string, near: Point | null = PARIS) => {
  const [found] = (await book.find(text, near)).places
  return found && `${found.name}, ${found.detail}`
}

describe('search on board', () => {
  test.each([
    ['4 rue de la republique versailles', '4 Rue de la République, 78000 Versailles'],
    ['versailles 4 bis rue de la république', '4 bis Rue de la République, 78000 Versailles'],
    ['4b r de la république 78', '4 bis Rue de la République, 78000 Versailles'],
    ['av gal leclerc', 'Avenue du Général Leclerc, 78000 Versailles'],
    ['rue de la repubique', 'Rue de la République, 75012 Paris'],
    ['rue de la répu', 'Rue de la République, 75012 Paris'],
    ['3 rue du 8 mai 1945', '3 Rue du 8 Mai 1945, 92110 Clichy'],
    ['8 rue du 8 mai 1945', '8 Rue du 8 Mai 1945, 92110 Clichy'],
    ['6 rue de paris clichy', '6 Rue de Paris, 92110 Clichy'],
    ['gare de lyon', 'Gare de Lyon, Gare · 75012 Paris'],
    ['ory', 'Aéroport de Paris-Orly, Aéroport · 75012 Paris'],
    ['versaille', 'Versailles, 78000 Versailles'],
  ])('%s', async (text, expected) => {
    expect(await first(text)).toBe(expected)
  })

  test('the nearest of two streets comes first', async () => {
    expect(await first('rue de la république', VERSAILLES)).toBe('Rue de la République, 78000 Versailles')
    expect(await first('rue de la république', PARIS)).toBe('Rue de la République, 75012 Paris')
  })

  test('a street without the number asked for shows as a street, next to where it would be', async () => {
    const [found] = (await book.find('40 rue de la république versailles', null)).places
    expect(found).toMatchObject({ name: 'Rue de la République', detail: '78000 Versailles' })
    expect(found!.longitude).toBeCloseTo(VERSAILLES[0] + 9e-4, 5)
  })

  test('knows when it is not the answer', async () => {
    expect((await book.find('rue de la république', PARIS)).sure).toBe(true)
    expect((await book.find('rue de la république marseille', PARIS)).sure).toBe(false)
    expect((await book.find('clermont-ferrand', PARIS)).places).toEqual([])
  })
})

test('a point is named after the nearest house, a famous place, or nothing', async () => {
  expect(await book.describe([2.35031, 48.85001])).toEqual({
    name: '3 Rue de la République',
    detail: '75012 Paris',
    longitude: 2.35031,
    latitude: 48.85001,
  })
  expect(await book.describe([2.3731, 48.8441])).toMatchObject({ name: 'Gare de Lyon' })
  expect(await book.describe([2.9, 48.3])).toBeNull()
  expect(await book.describe([4.85, 45.75])).toBeNull()
})

test('a house number is told from what looks like one', () => {
  const numberOf = (text: string) => readQuery(text).number
  expect(numberOf('12 bis rue de la paix')).toEqual({ value: 12, suffix: 'bis' })
  expect(numberOf('12b rue de la paix')).toEqual({ value: 12, suffix: 'b' })
  expect(numberOf("12 d'estienne d'orves")).toEqual({ value: 12, suffix: null })
  expect(numberOf('paris 15')).toBeNull()
  expect(numberOf('rue de la république 932')).toBeNull()
  expect(numberOf('avenue de la 2e division blindée')).toBeNull()
})

test('spellings of one name are one name', () => {
  expect(wordsOf('Bd St-Germain')).toEqual(wordsOf('boulevard saint germain'))
  expect(wordsOf('Rue François Ier')).toEqual(wordsOf('rue francois 1er'))
  expect(wordsOf('ALL. DU GAL. DE GAULLE')).toEqual(wordsOf('Allée du Général-de-Gaulle'))
})
