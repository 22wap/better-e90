import { onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { Place } from '../navigation'

/** The answer comes from on board: only two letters typed at once are worth waiting for. */
const TYPING_PAUSE_MS = 40

/** Places as one types. The previous ones stay until the next come. */
export function createPlaceSearch(find: (text: string, signal: AbortSignal) => Promise<Place[]>, pick: (place: Place) => void) {
  const text = ref('')
  /** null: nothing asked yet, or no answer. */
  const places = shallowRef<Place[] | null>(null)
  const failed = ref(false)
  /** What is shown answers an earlier text. */
  let outdated = false
  /** The first result is to be picked as soon as it is known. */
  let hurried = false
  let request: AbortController | undefined
  let pause: ReturnType<typeof setTimeout> | undefined

  async function search() {
    const { signal } = (request = new AbortController())
    const found = await find(text.value, signal).catch(() => null)
    if (signal.aborted) return
    places.value = found
    failed.value = !found
    outdated = false
    if (hurried) pickFirst()
  }

  /** Always of the text as it is now, even if its answer is still to come. */
  function pickFirst() {
    hurried = outdated
    const first = places.value?.[0]
    if (!outdated && first) pick(first)
  }

  function cancel() {
    clearTimeout(pause)
    request?.abort()
  }

  watch(
    text,
    next => {
      cancel()
      hurried = false
      outdated = next.trim() !== ''
      if (outdated) pause = setTimeout(search, TYPING_PAUSE_MS)
      else {
        places.value = null
        failed.value = false
      }
    },
    { flush: 'sync' },
  )
  onScopeDispose(cancel)

  return { text, places, failed, pickFirst }
}
