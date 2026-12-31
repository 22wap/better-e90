import { signalKeys } from '@e90/protocol'
import { describe, expect, test } from 'bun:test'
import { judgeRoundTrip, judgeSignals, runTest, type TestLine } from '../src/apps/settings/box-test'
import { tidyCameraAddress } from '../src/apps/settings/camera-address'
import { paints, toHex, toHsl } from '../src/apps/settings/colour'
import { tidyPlate } from '../src/apps/settings/plate'
import { sortMissing } from '../src/car'
import { defaultPreferences, readPreferences } from '../src/preferences/preferences'

describe('missing signals', () => {
  test('with the ignition off, silent control units are normal but a lost door contact is not', () => {
    const [fault, resting, ...rest] = sortMissing(['engine.oilTemperature', 'body.boot', 'alerts.faultCodes'], {
      awake: true,
      terminal: 'off',
    })
    expect(fault).toEqual({ silence: 'fault', count: 1, families: [{ family: 'body', labels: ['Coffre ouvert'] }] })
    expect(resting).toMatchObject({ silence: 'ignitionOff', count: 2 })
    expect(rest).toEqual([])
  })

  test('with the ignition on, the same silence is a fault', () => {
    expect(sortMissing(['engine.oilTemperature'], { awake: true, terminal: 'on' })).toMatchObject([{ silence: 'fault', count: 1 }])
  })

  test('a bumper without parking sensors is not a fault, one silent sensor among others is', () => {
    const front = ['parking.frontLeft', 'parking.frontLeftMid', 'parking.frontRightMid', 'parking.frontRight'] as const
    const on = { awake: true, terminal: 'on' } as const
    expect(sortMissing(front, on)).toMatchObject([{ silence: 'notFitted', count: 4 }])
    expect(sortMissing([...front, 'parking.rearLeft'], on)).toMatchObject([
      { silence: 'fault', count: 1, families: [{ family: 'parking', labels: ['Obstacle arrière gauche'] }] },
      { silence: 'notFitted', count: 4 },
    ])
    // Nothing tells one at rest from one that does not exist.
    expect(sortMissing(front, { awake: true, terminal: 'off' })).toMatchObject([{ silence: 'ignitionOff', count: 4 }])
  })

  test('a sleeping car says nothing, the buttons wired to the box still must', () => {
    const missing = signalKeys.filter(key => key !== 'power.awake')
    const groups = sortMissing(missing, { awake: false, terminal: null })
    expect(groups.map(({ silence }) => silence)).toEqual(['fault', 'asleep'])
    expect(groups[0]!.families.map(({ family }) => family)).toEqual(['controls'])
  })
})

describe('box test', () => {
  test('a failed line leaves the next ones untested', async () => {
    const ran: string[] = []
    const lines: Partial<TestLine>[] = [{}, {}, {}]
    const step = (label: string, verdict: 'ok' | 'failed') => ({
      label,
      run() {
        ran.push(label)
        return { verdict, text: label }
      },
    })
    await runTest(
      [step('a', 'ok'), step('b', 'failed'), step('c', 'ok')],
      (index, line) => Object.assign(lines[index]!, line),
      async () => {},
    )
    expect(ran).toEqual(['a', 'b'])
    expect(lines.map(({ state }) => state)).toEqual(['ok', 'failed', 'skipped'])
  })

  test('round trip: the middle time counts, one slow answer does not', () => {
    expect(judgeRoundTrip([8, 9, 300, 10, 9], 5)).toEqual({ verdict: 'ok', text: '9 ms (de 8 à 300)' })
    expect(judgeRoundTrip([240, 250, 260], 3).verdict).toBe('warning')
    expect(judgeRoundTrip([8, 9], 5).verdict).toBe('warning')
    expect(judgeRoundTrip([], 5).verdict).toBe('failed')
  })

  test('sensors that are not fitted are neither a problem nor at rest', () => {
    expect(judgeSignals(136, 140, [{ silence: 'notFitted', count: 4, families: [] }])).toEqual({
      verdict: 'ok',
      text: '136 sur 140, les autres ne sont pas installés',
    })
  })

  test('signals at rest are not a problem', () => {
    const resting = { silence: 'ignitionOff' as const, count: 50, families: [] }
    expect(judgeSignals(90, 140, [resting]).verdict).toBe('ok')
    expect(judgeSignals(89, 140, [{ ...resting, silence: 'fault', count: 1 }, resting])).toEqual({
      verdict: 'warning',
      text: '89 sur 140, 1 manquant',
    })
  })
})

test('a button this version added works on a screen whose buttons were saved before', () => {
  const { buttons } = readPreferences(JSON.stringify({ buttons: { console1: { do: 'assistant' } } }))
  expect(buttons).toEqual({ ...defaultPreferences().buttons, console1: { do: 'assistant' } })
})

test('mixing a colour by hand starts from the one on the car', () => {
  const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
  for (const { colour } of paints) {
    const back = channels(toHex(toHsl(colour)))
    channels(colour).forEach((channel, index) => expect(Math.abs(channel - back[index]!)).toBeLessThanOrEqual(3))
  }
})

test('a plate is written as on the car, however it was typed', () => {
  expect(tidyPlate('ab123cd')).toBe('AB-123-CD')
  expect(tidyPlate(' ab-123 cd ')).toBe('AB-123-CD')
  expect(tidyPlate('1234 abc 75')).toBe('1234 ABC 75')
  expect(tidyPlate('m-xy 1234')).toBe('M XY 1234')
  expect(tidyPlate(' - ')).toBe('')
})

test('the address of a camera is http, typed with or without saying so', () => {
  expect(tidyCameraAddress(' 192.168.1.50:8080/video ')).toBe('http://192.168.1.50:8080/video')
  expect(tidyCameraAddress('HTTPS://camera.local/a?b=c')).toBe('https://camera.local/a?b=c')
  expect(tidyCameraAddress('  ')).toBe('')
  for (const typed of ['rtsp://192.168.1.50/live', 'javascript:alert(1)', 'bonjour', 'http://', '192.168.1.50:99999']) expect(tidyCameraAddress(typed)).toBeNull()
})
