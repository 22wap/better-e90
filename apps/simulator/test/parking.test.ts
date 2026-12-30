import { expect, test } from 'bun:test'
import { NOTHING_NEAR } from '@e90/protocol'
import { Engine, STEP_SECONDS } from '../src/engine/engine'
import type { System } from '../src/engine/system'
import { parking } from '../src/engine/systems/parking'
import { Feed, noFaults } from '../src/server/feed'

const NAMES = ['rearLeft', 'rearLeftMid', 'rearRightMid', 'rearRight', 'frontLeft', 'frontLeftMid', 'frontRightMid', 'frontRight'] as const

function setup(scene: string) {
  const engine = new Engine([parking as unknown as System])
  engine.force('power.awake', true)
  engine.force('power.terminal', 'on')
  engine.setInput('parking.scene', scene)
  engine.step()
  return {
    engine,
    /** `metres` is negative backwards; `turn` in degrees to the left. */
    roll(metres: number, turn = 0, each?: () => void) {
      const steps = Math.round(Math.max(Math.abs(metres) / 0.02, Math.abs(turn)))
      engine.force('drive.direction', metres < 0 ? 'backward' : 'forward')
      engine.force('drive.speed', (Math.abs(metres) / steps / STEP_SECONDS) * 3.6)
      engine.force('drive.yawRate', turn / steps / STEP_SECONDS)
      for (let i = 0; i < steps; i++) {
        engine.step()
        each?.()
      }
      engine.force('drive.direction', 'stopped')
    },
    sensor: (name: (typeof NAMES)[number]) => engine.get(`parking.${name}`),
  }
}

test('a wall straight behind is heard by both sides alike, from 150 cm, and not in front', () => {
  const { roll, sensor } = setup('wall')
  roll(-2.4)
  expect(NAMES.map(sensor)).toEqual(NAMES.map(() => NOTHING_NEAR))
  roll(-0.6)
  expect(sensor('rearLeftMid')).toBeCloseTo(100, 0)
  expect(sensor('rearRightMid')).toBeCloseTo(100, 0)
  expect(sensor('rearLeft')).toBe(NOTHING_NEAR)
  roll(-0.6)
  expect(sensor('rearRight')).toBeCloseTo(52, 0)
  expect(sensor('rearLeft')).toBeCloseTo(sensor('rearRight'))
  expect(sensor('frontLeftMid')).toBe(NOTHING_NEAR)
})

test('a wall behind a car at an angle is nearer on one side, by what the angle says', () => {
  const { engine, sensor } = setup('wall')
  engine.surroundings.pose = { x: 0, y: -3, heading: (20 * Math.PI) / 180 }
  engine.step()
  expect(sensor('rearLeftMid')).toBeCloseTo(97, 0)
  expect(sensor('rearRightMid')).toBeCloseTo(115, 0)
})

test('turning right brings the wall that was behind to the right', () => {
  const { roll, sensor } = setup('wall')
  roll(-3.5)
  roll(0.15, -45)
  expect(sensor('rearRight')).toBeLessThan(60)
  expect(sensor('rearLeft')).toBe(NOTHING_NEAR)
})

test('a thin post never slips between two sensors, and only its side hears it', () => {
  const { roll, sensor } = setup('post')
  roll(-1.2)
  let last = NOTHING_NEAR
  roll(-1, 0, () => {
    const nearest = Math.min(sensor('rearRight'), sensor('rearRightMid'))
    expect(nearest).toBeLessThan(last === NOTHING_NEAR ? NOTHING_NEAR : last + 15)
    last = nearest
    expect([sensor('rearLeft'), sensor('rearLeftMid')]).toEqual([NOTHING_NEAR, NOTHING_NEAR])
  })
  expect(last).toBeLessThan(50)
})

test('the car stops against a wall, reads 0 and can drive away', () => {
  const { engine, roll, sensor } = setup('wall')
  roll(-5)
  expect(engine.surroundings.pose.y).toBeGreaterThanOrEqual(-4)
  expect(engine.surroundings.pose.y).toBeLessThan(-3.95)
  expect(sensor('rearLeftMid')).toBe(0)
  roll(1)
  expect(sensor('rearLeftMid')).toBeCloseTo(100, -1)
})

test('a low kerb is not heard and does not hold the car', () => {
  const { engine, roll, sensor } = setup('clear')
  engine.surroundings.obstacles = [{ kind: 'kerb', height: 0.12, corners: [[-3, -2], [3, -2], [3, -1.8], [-3, -1.8]] }]
  roll(-0.5)
  expect(sensor('rearLeftMid')).toBe(NOTHING_NEAR)
  roll(-1.5)
  expect(engine.surroundings.pose.y).toBeCloseTo(-2)
})

test('what was driven away from, or pushed at speed, is gone and can be laid again', () => {
  const { engine, roll, sensor } = setup('wall')
  roll(80)
  expect(engine.getInput('parking.scene')).toBe('clear')
  engine.setInput('parking.scene', 'queue')
  roll(2.5)
  expect(sensor('frontLeftMid')).toBeCloseTo(50, -1)
  engine.force('drive.speed', 50)
  engine.force('drive.direction', 'forward')
  for (let i = 0; i < 10; i++) engine.step()
  expect(engine.getInput('parking.scene')).toBe('clear')
  expect(sensor('frontLeftMid')).toBe(NOTHING_NEAR)
})

test('sensors that are not fitted are null for the screen, the others rest without ignition', () => {
  const { engine, roll } = setup('wall')
  roll(-3)
  const shown = () => {
    const patch = new Feed().next(engine, noFaults(), 0)!
    return NAMES.map(name => patch[`parking.${name}`])
  }
  const heard = [NOTHING_NEAR, 100, 100, NOTHING_NEAR]
  const ahead = [NOTHING_NEAR, NOTHING_NEAR, NOTHING_NEAR, NOTHING_NEAR]
  const absent = [null, null, null, null]
  expect(shown()).toEqual([...heard, ...ahead])
  engine.setInput('parking.fitted', 'rear')
  engine.step()
  expect(shown()).toEqual([...heard, ...absent])
  engine.setInput('parking.fitted', 'none')
  engine.step()
  expect(shown()).toEqual([...absent, ...absent])
  engine.setInput('parking.fitted', 'both')
  engine.force('power.terminal', 'off')
  engine.step()
  expect(shown()).toEqual([...ahead, ...ahead])
})
