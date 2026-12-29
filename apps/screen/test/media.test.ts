import { expect, test } from 'bun:test'
import type { CommandResult, DeviceState, Media } from '@e90/protocol'
import { createApp, effectScope, nextTick } from 'vue'
import { darkTint } from '../src/apps/media/cover-tint'
import { trackTime } from '../src/apps/media/track-time'
import { createDevice, deviceKey } from '../src/device/device'
import { useMedia } from '../src/device/domains/media'
import type { LinkEvents } from '../src/link/link'

const song: Media = {
  source: { kind: 'bluetooth', name: 'Téléphone' },
  title: 'Titre',
  artist: null,
  album: null,
  cover: null,
  duration: 200,
  elapsed: 30,
  playing: true,
}

function player(answer: CommandResult) {
  let events!: LinkEvents<Partial<DeviceState>>
  const sent: string[] = []
  const device = createDevice({
    open(given) {
      events = given
      return () => {}
    },
    send: async name => {
      sent.push(name)
      return answer
    },
    ping: async () => 1,
  })
  events.status('online')
  events.values({ media: song })
  const scope = effectScope()
  const app = createApp({})
  app.provide(deviceKey, device)
  const media = app.runWithContext(() => scope.run(useMedia)!)
  return { media, events, sent, scope }
}

test('play and pause answer at once, then follow the head unit', async () => {
  const { media, events, sent, scope } = player({ ok: true })
  const asked = media.toggle()
  expect(media.playing.value).toBe(false)
  await asked
  expect(media.playing.value).toBe(false)
  expect(sent).toEqual(['media.pause'])

  events.values({ media: { ...song, playing: false } })
  await nextTick()
  events.values({ media: song })
  await nextTick()
  expect(media.playing.value).toBe(true)
  scope.stop()
})

test('a refusal puts back what is really playing, and where', async () => {
  const { media, scope } = player({ ok: false, reason: 'unavailable' })
  await media.toggle()
  expect(media.playing.value).toBe(true)
  const asked = media.seek(150)
  expect(media.elapsed.value).toBe(150)
  await asked
  expect(media.elapsed.value).toBeCloseTo(30, 0)
  scope.stop()
})

test('the background takes the main colour of the cover, not its average, and none from a grey one', () => {
  const pixels = (...colours: [number, number, number][]) => colours.flatMap(colour => [...colour, 255])
  expect(darkTint(pixels([200, 20, 20], [200, 20, 20], [20, 20, 200]))).toStartWith('hsl(0 ')
  expect(darkTint(pixels([128, 128, 128], [250, 250, 248], [0, 0, 0]))).toBeNull()
})

test('track times', () => {
  expect(trackTime(7.9)).toBe('0:07')
  expect(trackTime(3729)).toBe('1:02:09')
})
