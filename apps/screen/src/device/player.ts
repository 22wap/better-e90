import type { CommandResult, Media } from '@e90/protocol'
import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { DeviceLink } from './device'

/** How long to trust what was asked before showing again what the head unit says. */
const SETTLE_MS = 2500

/** What is playing. `playing` and `elapsed` follow the finger at once, wherever it was. One per head unit. */
export function createPlayer(media: Readonly<Ref<Media | null>>, send: DeviceLink['send']) {
  const asked = ref<boolean | null>(null)
  const playing = computed(() => media.value !== null && (asked.value ?? media.value.playing))
  /** Where the song was, in seconds, and when. */
  const counted = shallowRef({ from: 0, since: 0 })
  let settling: ReturnType<typeof setTimeout> | undefined

  const countFrom = (seconds: number) => (counted.value = { from: seconds, since: performance.now() })
  /** Seconds, at this very instant. */
  function elapsed() {
    const { from, since } = counted.value
    return playing.value ? Math.min(media.value?.duration ?? Infinity, from + (performance.now() - since) / 1000) : from
  }

  watch(
    media,
    next => {
      if (next?.playing === asked.value) asked.value = null
      countFrom(next?.elapsed ?? 0)
    },
    { immediate: true, flush: 'sync' },
  )

  const follow = () => (asked.value = null)

  async function toggle(): Promise<CommandResult> {
    const wanted = !playing.value
    countFrom(elapsed())
    asked.value = wanted
    clearTimeout(settling)
    settling = setTimeout(follow, SETTLE_MS)
    const result = await (wanted ? send('media.play', {}) : send('media.pause', {}))
    if (!result.ok) follow()
    return result
  }

  async function seek(seconds: number): Promise<CommandResult> {
    const before = elapsed()
    countFrom(seconds)
    const result = await send('media.seek', { elapsed: seconds })
    if (!result.ok) countFrom(before)
    return result
  }

  return {
    media,
    playing,
    elapsed,
    /** Another value means another track. */
    track: computed(() => media.value && [media.value.source.name, media.value.title, media.value.artist, media.value.album].join('\n')),
    toggle,
    next: () => send('media.next', {}),
    previous: () => send('media.previous', {}),
    seek,
  }
}
