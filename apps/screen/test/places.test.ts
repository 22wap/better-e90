import { expect, test } from 'bun:test'
import { settle } from '../src/assistant/places'
import type { Place, Point } from '../src/navigation'

const here: Point = [2.35, 48.85]
const at = (name: string, detail: string, longitude: number, latitude: number): Place => ({ name, detail, longitude, latitude })

const melun = at('Gare de Melun', '77000 Melun', 2.655, 48.527)

test('goes straight to the only place that is all that was asked', () => {
  const others = [melun, at('Parking de la gare de Melun', '77000 Melun', 2.656, 48.528), at('Rue de la Gare', '77000 Melun', 2.65, 48.53)]
  expect(settle('la gare de Melun', others, here)).toEqual({ place: melun })
})

test('hears no accent and understands a town said after the address', () => {
  const address = at('12 Rue des Écoles', '94140 Alfortville', 2.42, 48.8)
  expect(settle('12 rue des ecoles Alfortville', [address, at('12 Rue des Écoles', '75005 Paris', 2.348, 48.849)], here)).toEqual({ place: address })
})

test('takes a station and its bus stops for one place', () => {
  const station = at('Melun', 'Gare · 77000 Melun', 2.655, 48.527)
  expect(settle('gare de Melun', [station, at('Gare de Melun', 'Gare routière · 77000 Melun', 2.656, 48.528)], here)).toEqual({ place: station })
})

test('asks between streets of the same name, three at most', () => {
  const streets = ['92150 Suresnes', '92380 Garches', '92190 Meudon', '93200 Saint-Denis'].map((town, i) => at('Rue de la République', town, 2.2 + i / 50, 48.85))
  expect(settle('rue de la République', streets, here)).toEqual({ choices: streets.slice(0, 3) })
})

test('does not ask about a namesake at the other end of the world', () => {
  const near = at('Saint-Denis', '93200', 2.354, 48.936)
  expect(settle('Saint-Denis', [at('Saint-Denis', '97400 La Réunion', 55.45, -20.88), near], here)).toEqual({ place: near })
})

test('never leaves by itself for something that was not said', () => {
  const other = at('Rue de Milan', '75009 Paris', 2.33, 48.88)
  expect(settle('gare de Melun', [other], here)).toEqual({ choices: [other] })
  expect(settle('gare de Melun', [], here)).toBeNull()
})
