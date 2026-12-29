import type { CommandResult } from '@e90/protocol'
import { computed, inject, onScopeDispose, ref, shallowRef, watch, type InjectionKey } from 'vue'
import { useMedia } from '../device'
import type { Playback, RecentItem, SpotifyApi } from './api'
import { SpotifyError, type SpotifyFailure } from './error'
import { sameTrack } from './match'
import type { SpotifySession } from './session'
import { createShelf } from './shelf'

/** Spotify learns of a new song a little after the phone. Past the last one, it is something else that is playing. */
const CHECKS_MS = [1500, 4000, 8000]
/** The song before did not come from Spotify: this one probably does not either. */
const STRANGER_CHECKS_MS = [4000]
const LOOK_CHECKS_MS = [0, 4000, 8000]
const FRESH_MS = 10_000
/** Out of reach, the network is tried again this often: such a request never leaves the car. */
const RETRY_MS = 60_000
const PLAYLISTS_KEPT_MS = 10 * 60_000
const RECENTS_KEPT_MS = 60_000

const refusals: Record<SpotifyFailure, string> = {
  unreachable: 'Spotify ne répond pas',
  signedOut: 'Spotify n’est plus connecté',
  refused: 'Refusé par Spotify',
  noDevice: 'Spotify n’est pas ouvert sur le téléphone',
  limited: 'Spotify demande de patienter',
}

const failureOf = (error: unknown) => {
  if (error instanceof SpotifyError) return error.failure
  throw error
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
  })
}

export type Spotify = ReturnType<typeof createSpotify>

/**
 * What Spotify adds to the music of the head unit, as long as it is what the head unit plays. One per screen.
 * It is asked when the song changes and when a page opens, never on a clock.
 */
export function createSpotify(session: SpotifySession, api: SpotifyApi) {
  const { media, track } = useMedia()
  const usable = computed(() => session.connected.value && session.problem.value === null)
  const playback = shallowRef<Playback | null>(null)
  const active = ref(false)
  const current = computed(() => {
    const item = active.value ? playback.value?.current : null
    return item && media.value && sameTrack(media.value, item) ? item : null
  })

  const playlists = createShelf(api.playlists, PLAYLISTS_KEPT_MS)
  const recents = createShelf(api.recents, RECENTS_KEPT_MS)

  let readAt = 0
  let stranger = false
  let following = new AbortController()

  async function read(signal: AbortSignal): Promise<'found' | 'other' | SpotifyFailure> {
    try {
      const next = await api.playback()
      if (signal.aborted || !next.current || !media.value || !sameTrack(media.value, next.current)) return 'other'
      playback.value = next
      readAt = Date.now()
      active.value = true
      return 'found'
    } catch (error) {
      return failureOf(error)
    }
  }

  async function follow(checks: readonly number[]) {
    following.abort()
    const { signal } = (following = new AbortController())
    let wait = checks[0]
    for (let check = 1; wait !== undefined; check++) {
      await sleep(wait, signal)
      if (signal.aborted) return
      const outcome = await read(signal)
      if (signal.aborted) return
      if (outcome === 'found') {
        stranger = false
        return
      }
      if (outcome === 'refused') return session.end('refused')
      if (outcome === 'limited') {
        // What is known stays good as long as the songs come in the expected order.
        if (!current.value) active.value = false
        wait = api.pause()
        continue
      }
      wait = checks[check]
      if (wait === undefined) {
        active.value = false
        stranger = outcome === 'other'
        if (outcome === 'unreachable') wait = RETRY_MS
      }
    }
  }

  /** The next song was in the queue: no need to wait for Spotify to move on. */
  function advance() {
    const { queue = [] } = playback.value ?? {}
    const at = queue.findIndex(item => sameTrack(media.value!, item))
    if (at >= 0) playback.value = { current: queue[at]!, queue: queue.slice(at + 1) }
  }

  watch(
    [track, usable],
    () => {
      if (usable.value && media.value) {
        if (active.value && !current.value) advance()
        void follow(stranger ? STRANGER_CHECKS_MS : CHECKS_MS)
        return
      }
      following.abort()
      active.value = false
      stranger = false
    },
    { immediate: true },
  )
  watch(session.connected, connected => {
    if (connected) return
    playback.value = null
    playlists.empty()
    recents.empty()
  })

  const onNetwork = () => void (usable.value && media.value && follow(CHECKS_MS))
  addEventListener('online', onNetwork)
  addEventListener('offline', onNetwork)
  onScopeDispose(() => {
    following.abort()
    removeEventListener('online', onNetwork)
    removeEventListener('offline', onNetwork)
  })

  async function command(sent: Promise<void>): Promise<CommandResult> {
    try {
      await sent
      void follow(CHECKS_MS)
      return { ok: true }
    } catch (error) {
      return { ok: false, reason: 'unavailable', detail: refusals[failureOf(error)] }
    }
  }

  return {
    /** Spotify is connected and is what the head unit plays: its pages have something to show. */
    active,
    /** What is playing, as Spotify knows it. null as soon as there is a doubt. */
    current,
    queue: computed(() => playback.value?.queue ?? []),
    playlists,
    recents,
    /** The driver looks at the queue. */
    refresh: () => void (Date.now() - readAt > FRESH_MS && follow(LOOK_CHECKS_MS)),
    playPlaylist: (uri: string) => command(api.playPlaylist(uri)),
    playItem: (item: RecentItem) => command(api.playItem(item)),
    enqueue: (uri: string) => command(api.enqueue(uri)),
  }
}

export const spotifyKey: InjectionKey<Spotify> = Symbol('spotify')

export function useSpotify(): Spotify {
  const spotify = inject(spotifyKey)
  if (!spotify) throw new Error('No Spotify provided')
  return spotify
}
