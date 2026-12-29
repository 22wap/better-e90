import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { DeviceState, Media } from '@e90/protocol'
import { createApp, effectScope, nextTick } from 'vue'
import { createDevice, deviceKey } from '../src/device/device'
import type { LinkEvents } from '../src/link/link'
import { createApi, type Playback, type SpotifyApi, type SpotifyItem } from '../src/spotify/api'
import { SpotifyError } from '../src/spotify/error'
import { sameTrack } from '../src/spotify/match'
import { challengeFor } from '../src/spotify/pkce'
import { createSession } from '../src/spotify/session'
import { createSpotify } from '../src/spotify/spotify'

const PAGE = 'http://127.0.0.1:5174/?car=ws://127.0.0.1:4100/car'
const CLIENT = 'c'.repeat(32)

/** The parts of a browser the session needs, on a page of the given address. */
function openPage(address: string) {
  const url = new URL(address)
  const page = {
    left: null as string | null,
    href: address,
    origin: url.origin,
    hostname: url.hostname,
    search: url.search,
    assign: (to: string) => void (page.left = to),
  }
  Object.assign(globalThis, { location: page, history: { replaceState: (_: null, __: string, to: string) => void (page.href = to) } })
  return page
}

function createStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  }
}

/** Accounts and Web API in one: it checks the PKCE proof, and each refresh token only works once. */
function createFakeSpotify() {
  const state = { challenge: '', access: 'access-0', refresh: 'refresh-0', renewals: 0, revoked: false, limited: 0, asked: 0 }
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      if (new URL(request.url).pathname !== '/api/token') {
        state.asked++
        if (state.limited) return Response.json({ error: { status: 429 } }, { status: 429 })
        if (request.headers.get('Authorization') !== `Bearer ${state.access}`) return Response.json({}, { status: 401 })
        return Response.json({ currently_playing: null, queue: [] })
      }
      const body = new URLSearchParams(await request.text())
      const proven =
        body.get('grant_type') === 'authorization_code'
          ? body.get('code') === 'code' && (await challengeFor(body.get('code_verifier')!)) === state.challenge
          : body.get('refresh_token') === state.refresh && !state.revoked
      if (!proven || body.get('client_id') !== CLIENT) return Response.json({ error: 'invalid_grant' }, { status: 400 })
      state.renewals++
      state.access = `access-${state.renewals}`
      state.refresh = `refresh-${state.renewals}`
      return Response.json({ access_token: state.access, refresh_token: state.refresh, expires_in: 3600 })
    },
  })
  return { state, address: server.url.origin, stop: () => server.stop(true) }
}

let fake: ReturnType<typeof createFakeSpotify>

beforeEach(() => {
  fake = createFakeSpotify()
  let last: Promise<unknown> = Promise.resolve()
  const locks = { request: (_: string, work: () => Promise<unknown>) => (last = last.then(work, work)) }
  Object.assign(globalThis, { localStorage: createStorage(), sessionStorage: createStorage(), isSecureContext: true })
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true })
  openPage(PAGE)
})

afterEach(async () => {
  await fake.stop()
  for (const name of ['localStorage', 'sessionStorage', 'isSecureContext', 'location', 'history']) Reflect.deleteProperty(globalThis, name)
  Reflect.deleteProperty(navigator, 'locks')
})

function connectedSession(expiresAt: number) {
  localStorage.setItem('e90.spotify', JSON.stringify({ clientId: CLIENT, tokens: { access: 'access-0', refresh: 'refresh-0', expiresAt } }))
  return createSession(fake.address)
}

test('the challenge is the one of the standard', async () => {
  expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

test('signing in proves who asked, and gives the page its address back', async () => {
  const page = openPage(PAGE)
  const before = createSession(fake.address)
  before.setClientId(CLIENT)
  await before.connect()
  const question = new URL(page.left!).searchParams
  expect(question.get('redirect_uri')).toBe('http://127.0.0.1:5174/')
  fake.state.challenge = question.get('code_challenge')!

  const back = openPage(`http://127.0.0.1:5174/?code=code&state=${question.get('state')}`)
  const after = createSession(fake.address)
  expect(back.href).toBe(PAGE)
  await Bun.sleep(50)
  expect(after.connected.value).toBe(true)
  expect(await after.access()).toBe('access-1')
})

test('an answer nobody here asked for is not used', async () => {
  const session = createSession(fake.address)
  session.setClientId(CLIENT)
  await session.connect()
  openPage('http://127.0.0.1:5174/?code=code&state=other')
  const after = createSession(fake.address)
  expect(after.connected.value).toBe(false)
  expect(after.problem.value).toBe('signIn')
  expect(fake.state.renewals).toBe(0)
})

test('an expired token is renewed once for everyone, and the new refresh token is kept', async () => {
  const session = connectedSession(0)
  expect(await Promise.all([session.access(), session.access()])).toEqual(['access-1', 'access-1'])
  expect(fake.state.renewals).toBe(1)
  expect(await session.access('access-1')).toBe('access-2')
})

test('a token refused before its time is renewed, and the request goes through', async () => {
  const session = connectedSession(Date.now() + 3_600_000)
  fake.state.access = 'another'
  expect(await createApi(session, fake.address).playback()).toEqual({ current: null, queue: [] })
  expect(fake.state.renewals).toBe(1)
})

test('access taken back disconnects; no network does not', async () => {
  fake.state.revoked = true
  const revoked = connectedSession(0)
  expect(await revoked.access()).toBeNull()
  expect(revoked.connected.value).toBe(false)
  expect(revoked.problem.value).toBe('expired')

  const alone = connectedSession(0)
  await fake.stop()
  await expect(alone.access()).rejects.toBeInstanceOf(SpotifyError)
  expect(alone.connected.value).toBe(true)
})

test('told to slow down, it stops asking', async () => {
  const api = createApi(connectedSession(Date.now() + 3_600_000), fake.address)
  fake.state.limited = 1
  await expect(api.playback()).rejects.toThrow('limited')
  await expect(api.playlists()).rejects.toThrow('limited')
  expect(fake.state.asked).toBe(1)
})

const item = (title: string, artists = ['Halogène'], duration = 200): SpotifyItem => ({
  uri: `spotify:track:${title}`,
  title,
  artists,
  cover: `${title}.jpg`,
  thumbnail: null,
  duration,
})
const heard = (title: string, artist: string | null = 'Halogène', duration: number | null = 200): Media => ({
  source: { kind: 'bluetooth', name: 'Téléphone' },
  title,
  artist,
  album: null,
  cover: null,
  duration,
  elapsed: 0,
  playing: true,
})

test('the same song is recognised however the phone writes it', () => {
  const song = item('Été (feat. Nora)', ['Halogène', 'Nora'])
  expect(sameTrack(heard('Ete (Feat. Nora)', 'halogene, Nora'), song)).toBe(true)
  expect(sameTrack(heard('Été (feat. Nora)', null, 201), song)).toBe(true)
  expect(sameTrack(heard('Été (feat. Nora)', null, 260), song)).toBe(false)
  expect(sameTrack(heard('Été (feat. Nora)', 'Norah'), song)).toBe(false)
  expect(sameTrack(heard('Été'), song)).toBe(false)
  expect(sameTrack(heard('!!!'), item('???'))).toBe(false)
})

test('the queue moves on with the song, and Spotify’s cover never goes with another one', async () => {
  let events!: LinkEvents<Partial<DeviceState>>
  const device = createDevice({ open: given => ((events = given), () => {}), send: async () => ({ ok: true }), ping: async () => 1 })
  events.status('online')
  events.values({ media: heard('Un') })
  const known: Playback = { current: item('Un'), queue: [item('Deux'), item('Trois')] }
  const api = { playback: async () => known } as unknown as SpotifyApi

  const scope = effectScope()
  const app = createApp({}).provide(deviceKey, device)
  const spotify = app.runWithContext(() => scope.run(() => createSpotify(connectedSession(Date.now() + 3_600_000), api))!)
  expect(spotify.active.value).toBe(false)
  spotify.refresh()
  await Bun.sleep(20)
  expect(spotify.active.value).toBe(true)
  expect(spotify.current.value?.cover).toBe('Un.jpg')

  events.values({ media: heard('Deux') })
  await nextTick()
  expect(spotify.current.value?.cover).toBe('Deux.jpg')
  expect(spotify.queue.value.map(({ title }) => title)).toEqual(['Trois'])

  events.values({ media: heard('À la radio', 'Une station') })
  await nextTick()
  expect(spotify.current.value).toBeNull()

  events.values({ media: null })
  await nextTick()
  expect(spotify.active.value).toBe(false)
  scope.stop()
})
