import { expect, test } from 'bun:test'
import { Engine, STEP_SECONDS } from '../src/engine/engine'
import type { System } from '../src/engine/system'
import { body } from '../src/engine/systems/body'

function setup() {
  const engine = new Engine([body as unknown as System])
  const run = (seconds: number) => {
    for (let i = Math.round(seconds / STEP_SECONDS); i > 0; i--) engine.step()
  }
  const press = (button: string) => {
    engine.setInput('body.remote', button)
    run(0.1)
  }
  return { engine, run, press }
}

test('a window takes seconds to open and stays where it is stopped', () => {
  const { engine, run } = setup()
  engine.force('power.terminal', 'on')
  run(0.1)
  expect(engine.command('body.moveWindow', { window: 'rearLeft', action: 'open' })).toEqual({ ok: true })
  run(2)
  const halfway = engine.get('body.windowRearLeft')
  expect(halfway).toBeCloseTo(50, 0)
  engine.command('body.moveWindow', { window: 'rearLeft', action: 'stop' })
  run(3)
  expect(engine.get('body.windowRearLeft')).toBe(halfway)
  engine.command('body.moveWindow', { window: 'rearLeft', action: 'close' })
  run(3)
  expect(engine.get('body.windowRearLeft')).toBe(0)
})

test('windows still move after ignition off, until a front door opens', () => {
  const { engine, run } = setup()
  const open = { window: 'frontLeft', action: 'open' }
  engine.force('power.terminal', 'on')
  run(0.1)
  engine.force('power.terminal', 'off')
  run(1)
  expect(engine.command('body.moveWindow', open)).toEqual({ ok: true })
  engine.setInput('body.doorFrontLeft', true)
  run(0.1)
  expect(engine.command('body.moveWindow', open)).toMatchObject({ reason: 'unavailable' })
})

test('opening a door of a car locked with the remote sets the alarm off, unlocking silences it', () => {
  const { engine, run, press } = setup()
  press('unlock')
  expect(engine.get('body.lock')).toBe('unlocked')
  expect(engine.get('body.remoteButton')).toBe('unlock')
  run(1)
  expect(engine.get('body.remoteButton')).toBe('none')
  press('lock')
  expect(engine.get('body.lock')).toBe('secured')
  expect(engine.get('body.alarm')).toBe('off')
  run(5)
  expect(engine.get('body.alarm')).toBe('armed')
  engine.setInput('body.doorRearRight', true)
  run(0.1)
  expect(engine.get('body.alarm')).toBe('triggered')
  press('unlock')
  expect(engine.get('body.alarm')).toBe('off')
})

test('a key with an empty battery cannot unlock the car', () => {
  const { engine, press } = setup()
  engine.setInput('body.keyBattery', 'empty')
  press('unlock')
  expect(engine.get('body.lock')).toBe('locked')
  expect(engine.get('body.remoteButton')).toBe('none')
  engine.setInput('body.keyBattery', 'low')
  press('unlock')
  expect(engine.get('body.lock')).toBe('unlocked')
})

test('the owner opens the boot of an armed car without setting the alarm off', () => {
  const { engine, run, press } = setup()
  press('lock')
  run(5)
  press('boot')
  expect(engine.get('body.boot')).toBe(true)
  expect(engine.get('body.alarm')).toBe('armed')
  engine.setInput('body.boot', false)
  run(1)
  engine.setInput('body.boot', true)
  run(0.1)
  expect(engine.get('body.alarm')).toBe('triggered')
})

test('doors lock when driving off and unlock when the key is removed', () => {
  const { engine, run, press } = setup()
  press('unlock')
  engine.force('power.terminal', 'on')
  engine.force('drive.speed', 10)
  run(1)
  expect(engine.get('body.lock')).toBe('unlocked')
  engine.force('drive.speed', 20)
  run(0.1)
  expect(engine.get('body.lock')).toBe('locked')
  engine.force('drive.speed', 0)
  run(1)
  expect(engine.get('body.lock')).toBe('locked')
  engine.force('power.terminal', 'off')
  run(0.1)
  expect(engine.get('body.lock')).toBe('unlocked')
})
