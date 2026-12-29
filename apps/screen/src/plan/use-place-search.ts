import { onScopeDispose, ref, shallowRef, watch } from 'vue'
import { usePosition } from '../device'
import { useNavigation, type Place } from '../navigation'

/** The answer comes from on board: only two letters typed at once are worth waiting for. */
const TYPING_PAUSE_MS = 40

/** Places as one types. The previous ones stay until the next come. */
export function usePlaceSearch() {
  const { find } = useNavigation()
  const { position } = usePosition()
  const text = ref('')
  /** null: nothing asked yet. */
  const places = shallowRef<Place[] | null>(null)
  const failed = ref(false)
  let request: AbortController | undefined
  let pause: ReturnType<typeof setTimeout> | undefined

  async function search() {
    const { signal } = (request = new AbortController())
    const here = position.value
    try {
      const found = await find(text.value, here && [here.longitude, here.latitude], signal)
      if (signal.aborted) return
      places.value = found
      failed.value = false
    } catch {
      if (!signal.aborted) failed.value = true
    }
  }

  function cancel() {
    clearTimeout(pause)
    request?.abort()
  }

  watch(text, next => {
    cancel()
    if (next.trim()) pause = setTimeout(search, TYPING_PAUSE_MS)
    else {
      places.value = null
      failed.value = false
    }
  })
  onScopeDispose(cancel)

  return { text, places, failed }
}
