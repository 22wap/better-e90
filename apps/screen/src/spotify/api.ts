import { SpotifyError } from './error'
import type { SpotifySession } from './session'

const TIMEOUT_MS = 8000
/** Browsers are not shown how long Spotify asks to wait (`Retry-After` is not exposed to them). Quotas come back much later than bursts. */
const LIMITED_MS = 30_000
const QUOTA_MS = 60 * 60_000
/** Pixels: the big cover, and the lists. */
const COVER = 600
const THUMBNAIL = 220

export type SpotifyItem = {
  uri: string
  title: string
  artists: string[]
  cover: string | null
  thumbnail: string | null
  /** Seconds. */
  duration: number
}
/** `from`: the playlist or the album it was heard in, so that the music goes on after it. */
export type RecentItem = SpotifyItem & { from: string | null }
export type Playlist = { uri: string; name: string; thumbnail: string | null }
export type Playback = { current: SpotifyItem | null; queue: SpotifyItem[] }

type Image = { url: string; width: number | null }
type Item = {
  uri: string
  name: string
  duration_ms: number
  artists?: { name: string }[]
  album?: { uri: string | null; images: Image[] }
  /** Podcasts have these instead. */
  show?: { name: string }
  images?: Image[]
}
type History = { items: { track: Item; context: { type: string; uri: string } | null }[] }

/** Images come widest first, sometimes without their size. */
const imageOf = (images: Image[] | null | undefined, width: number) =>
  (images?.findLast(image => image.width !== null && image.width >= width) ?? images?.[0])?.url ?? null

function itemFrom({ uri, name, duration_ms, artists, album, show, images }: Item): SpotifyItem {
  const covers = album?.images ?? images
  return {
    uri,
    title: name,
    artists: artists?.map(artist => artist.name) ?? (show ? [show.name] : []),
    cover: imageOf(covers, COVER),
    thumbnail: imageOf(covers, THUMBNAIL),
    duration: duration_ms / 1000,
  }
}

export type SpotifyApi = ReturnType<typeof createApi>

/** The few requests the screen makes. They fail with a `SpotifyError` and nothing else. */
export function createApi(session: SpotifySession, address = 'https://api.spotify.com/v1') {
  let closedUntil = 0

  async function request(method: 'GET' | 'PUT' | 'POST', path: string, body?: object): Promise<Response> {
    if (Date.now() < closedUntil) throw new SpotifyError('limited')
    const send = (token: string) =>
      fetch(address + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }).catch(() => {
        throw new SpotifyError('unreachable')
      })

    let token = await session.access()
    let response = token ? await send(token) : null
    if (token && response?.status === 401) {
      token = await session.access(token)
      response = token ? await send(token) : null
      if (response?.status === 401) session.end('expired')
    }
    if (!response || response.status === 401) throw new SpotifyError('signedOut')
    if (response.ok) return response
    if (response.status === 429) {
      const { error } = (await response.json().catch(() => ({}))) as { error?: { reason?: string } }
      closedUntil = Date.now() + (error?.reason === 'QUOTA_EXCEEDED' ? QUOTA_MS : LIMITED_MS)
      throw new SpotifyError('limited')
    }
    throw new SpotifyError(response.status === 403 ? 'refused' : response.status === 404 ? 'noDevice' : 'unreachable')
  }

  /** null: nothing to say, as when nothing has been playing for a while. */
  async function read<T>(path: string): Promise<T | null> {
    const response = await request('GET', path)
    if (response.status === 204) return null
    return (await response.json().catch(() => {
      throw new SpotifyError('unreachable')
    })) as T
  }

  return {
    /** Milliseconds before Spotify can be asked anything again. */
    pause: () => Math.max(0, closedUntil - Date.now()),

    async playback(): Promise<Playback> {
      const answer = await read<{ currently_playing: Item | null; queue: Item[] }>('/me/player/queue')
      return { current: answer?.currently_playing ? itemFrom(answer.currently_playing) : null, queue: answer?.queue.map(itemFrom) ?? [] }
    },

    async playlists(): Promise<Playlist[]> {
      const answer = await read<{ items: { uri: string; name: string; images: Image[] | null }[] }>('/me/playlists?limit=50')
      return answer?.items.map(({ uri, name, images }) => ({ uri, name, thumbnail: imageOf(images, THUMBNAIL) })) ?? []
    },

    /** The latest first, each one once. */
    async recents(): Promise<RecentItem[]> {
      const answer = await read<History>('/me/player/recently-played?limit=30')
      const items = answer?.items.map(({ track, context }) => ({
        ...itemFrom(track),
        from: context?.type === 'playlist' || context?.type === 'album' ? context.uri : (track.album?.uri ?? null),
      }))
      return [...new Map(items?.toReversed().map(item => [item.uri, item])).values()].toReversed()
    },

    async playPlaylist(uri: string) {
      await request('PUT', '/me/player/play', { context_uri: uri })
    },

    async playItem({ uri, from }: RecentItem) {
      await request('PUT', '/me/player/play', from ? { context_uri: from, offset: { uri } } : { uris: [uri] })
    },

    async enqueue(uri: string) {
      await request('POST', `/me/player/queue?uri=${encodeURIComponent(uri)}`)
    },
  }
}
