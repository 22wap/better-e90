import type { CommandResult } from '@e90/protocol'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useDevice, useDeviceCommand } from '../device'

const TICK_MS = 500
/** How long to trust what was asked before showing again what the head unit says. */
const SETTLE_MS = 2500

/** What is playing. `elapsed` keeps counting between two messages, `playing` and `elapsed` follow the finger at once. */
export function useMedia() {
  const media = useDevice().topic('media')
  const asked = ref<boolean | null>(null)
  const playing = computed(() => media.value !== null && (asked.value ?? media.value.playing))
  const elapsed = ref(0)
  let countedFrom = 0
  let countedSince = 0
  let settling: ReturnType<typeof setTimeout> | undefined

  function countFrom(seconds: number) {
    countedFrom = seconds
    countedSince = performance.now()
    elapsed.value = seconds
  }
  function count() {
    elapsed.value = Math.min(media.value?.duration ?? Infinity, countedFrom + (performance.now() - countedSince) / 1000)
  }
  watch(
    media,
    next => {
      if (next?.playing === asked.value) asked.value = null
      countFrom(next?.elapsed ?? 0)
    },
    { immediate: true },
  )
  watch(
    playing,
    (on, _, onCleanup) => {
      if (!on) return
      const timer = setInterval(count, TICK_MS)
      onCleanup(() => clearInterval(timer))
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(settling))

  const play = useDeviceCommand('media.play')
  const pause = useDeviceCommand('media.pause')
  const next = useDeviceCommand('media.next')
  const previous = useDeviceCommand('media.previous')
  const seekTo = useDeviceCommand('media.seek')

  const follow = () => (asked.value = null)

  async function toggle(): Promise<CommandResult> {
    const wanted = !playing.value
    if (!wanted) count()
    countFrom(elapsed.value)
    asked.value = wanted
    clearTimeout(settling)
    settling = setTimeout(follow, SETTLE_MS)
    const result = await (wanted ? play({}) : pause({}))
    if (!result.ok) follow()
    return result
  }

  async function seek(seconds: number): Promise<CommandResult> {
    const before = elapsed.value
    countFrom(seconds)
    const result = await seekTo({ elapsed: seconds })
    if (!result.ok) countFrom(before)
    return result
  }

  return {
    media,
    elapsed,
    playing,
    /** Another value means another track. */
    track: computed(() => media.value && [media.value.source.name, media.value.title, media.value.artist, media.value.album].join('\n')),
    toggle,
    next: () => next({}),
    previous: () => previous({}),
    seek,
  }
}
