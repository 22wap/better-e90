import { expect, test } from 'bun:test'
import { isSignalKey } from '@e90/protocol'
import { readdirSync } from 'node:fs'
import { Engine } from '../src/engine/engine'
import { systems } from '../src/engine/systems'
import { ScenarioPlayer } from '../src/scenario/player'
import type { Expectation, Scenario } from '../src/scenario/scenario'

const folder = new URL('../scenarios/', import.meta.url)
const names = readdirSync(folder)
  .filter(file => file.endsWith('.json'))
  .map(file => file.slice(0, -5))
const scenarios: Record<string, Scenario> = Object.fromEntries(
  await Promise.all(names.map(async name => [name, await Bun.file(new URL(`${name}.json`, folder)).json()] as const)),
)

const drives = ({ steps }: Scenario) =>
  steps.some(({ inputs }) => Number(inputs?.['drive.targetSpeed'] ?? 0) > 0 || Number(inputs?.['drive.throttle'] ?? 0) > 0)

function check(engine: Engine, { at, shows = [], hides = [], signals = {} }: Expectation) {
  const shown = engine.get('alerts.checkControl')
  expect({ at, missing: shows.filter(id => !shown.includes(id)), unwanted: hides.filter(id => shown.includes(id)) }).toEqual({ at, missing: [], unwanted: [] })
  for (const [key, wanted] of Object.entries(signals)) {
    if (!isSignalKey(key)) throw new Error(`unknown signal ${key}`)
    const value = engine.get(key)
    const fits = isRange(wanted) ? Number(value) >= (wanted.min ?? -Infinity) && Number(value) <= (wanted.max ?? Infinity) : value === wanted
    expect({ at, key, value, wanted, fits }).toMatchObject({ fits: true })
  }
}
type Range = { min?: number; max?: number }
const isRange = (wanted: unknown): wanted is Range => typeof wanted === 'object' && !Array.isArray(wanted)

test.each(names)('%s plays to its end and shows what it promises', name => {
  const scenario = scenarios[name]!
  const times = scenario.steps.map(step => step.at)
  expect(times).toEqual(times.toSorted((a, b) => a - b))
  expect(times[0]).toBeGreaterThanOrEqual(0)
  const expected = [...scenario.expects!]
  expect(expected).not.toBeEmpty()
  for (const { at, over = 0 } of scenario.steps) expect(at + over).toBeLessThan(scenario.duration)

  const engine = new Engine(systems)
  // The player ignores refused commands: collect them, a scenario must not rely on one.
  const refused: unknown[] = []
  const send = engine.command.bind(engine)
  engine.command = (command, args) => {
    const result = send(command, args)
    if (!result.ok) refused.push({ command, at: engine.time, ...result })
    return result
  }

  const player = new ScenarioPlayer(engine, { [name]: { ...scenario, loop: false } })
  const odometer = engine.get('trip.odometer')
  player.play(name)
  while (player.current) {
    player.advance()
    engine.step()
    if (expected[0] && engine.time >= expected[0].at) check(engine, expected.shift()!)
  }
  expect(expected).toEqual([])
  expect(refused).toEqual([])
  if (drives(scenario)) expect(engine.get('trip.odometer') - odometer).toBeGreaterThan(0.05)
})
