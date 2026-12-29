import { expect, test } from 'bun:test'
import { median, merge, report, width, type Result, type Row } from '../bench/report'
import { choosePhases } from '../bench/trip'

const guided: Row = { phase: 'guidée', busy: 34, map: 19, car: 0, draws: 83, triangles: 278, uploads: 165 }
const result = (row: Partial<Row>, load = 0): Result => ({
  name: 'x', date: '', slowdown: 4, mounted: 1000, revealed: 5000, assets: [], load, rows: [{ ...guided, ...row }],
})
const verdicts = (now: Result, before: Result) => report(now, before).split('\n').filter(line => /^(Mieux|Moins bien|- )/.test(line))

test('a small difference is noise, a big one is told', () => {
  expect(verdicts(result({ busy: 37, draws: 85 }), result({}))).toEqual(['Mieux (0)', 'Moins bien (0)'])
  expect(verdicts(result({ busy: 50, draws: 40 }), result({}))).toEqual([
    'Mieux (1)',
    '- guidée, tracés : 83 → 40 /image',
    'Moins bien (1)',
    '- guidée, fil principal : 34 → 50 %',
  ])
})

test('on a busy machine only counts are judged', () => {
  expect(verdicts(result({ busy: 90, triangles: 100 }, 3), result({}))).toEqual(['Mieux (1)', '- guidée, triangles : 278 → 100 k/image', 'Moins bien (0)'])
})

test('averages per picture are not compared when the map and the car took other parts', () => {
  expect(verdicts(result({ map: 5, car: 5, draws: 50 }), result({}))).toEqual(['Mieux (0)', 'Moins bien (0)'])
})

test('several passes give a median and a spread, even when one of them lacks a phase', () => {
  const passes: Row[][] = [[{ phase: 'a', busy: 1 }, { phase: 'b', busy: 5 }], [{ phase: 'a', busy: 9 }], [{ phase: 'a', busy: 2 }, { phase: 'b', busy: 7 }]]
  expect(merge(passes, median)).toEqual([{ phase: 'a', busy: 2 }, { phase: 'b', busy: 6 }])
  expect(merge(passes, width)).toEqual([{ phase: 'a', busy: 8 }, { phase: 'b', busy: 2 }])
})

test('phases are chosen by a part of their name, without accents', () => {
  const phases = { données: {}, 'données en roulant': {}, départ: {}, mémoire: { optional: true as const } }
  expect(choosePhases(phases, undefined)).toEqual(['données', 'données en roulant', 'départ'])
  expect(choosePhases(phases, 'donnees')).toEqual(['données'])
  expect(choosePhases(phases, 'roulant, mem')).toEqual(['données en roulant', 'mémoire'])
  expect(() => choosePhases(phases, 'nuit')).toThrow('nuit')
})
