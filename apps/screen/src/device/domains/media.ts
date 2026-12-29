import { onScopeDispose, ref, watch } from 'vue'
import { useDevice } from '../device'

const TICK_MS = 500

export const useMedia = () => useDevice().player

/** The position in the song, counted on for who shows it. */
export function useElapsed() {
  const { elapsed, playing } = useMedia()
  const shown = ref(elapsed())
  const count = () => (shown.value = elapsed())
  let timer: ReturnType<typeof setInterval> | undefined
  watch(elapsed, count)
  watch(
    playing,
    on => {
      clearInterval(timer)
      if (on) timer = setInterval(count, TICK_MS)
    },
    { immediate: true },
  )
  onScopeDispose(() => clearInterval(timer))
  return shown
}
