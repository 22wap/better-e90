import type { RearCamera } from '@e90/protocol'
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import { sourceOf, type Show } from './sources'
import { supervise, type PictureState } from './supervisor'

/** Shows the camera in `frame` as long as the caller lives and the page is seen. */
export function usePicture(camera: () => RearCamera, frame: Readonly<Ref<HTMLElement | null>>) {
  const state = shallowRef<PictureState>('opening')
  /** Width over height of what the camera gives. */
  const aspect = shallowRef(16 / 9)
  const seen = shallowRef(!document.hidden)
  const look = () => (seen.value = !document.hidden)
  document.addEventListener('visibilitychange', look)
  onScopeDispose(() => document.removeEventListener('visibilitychange', look))

  const show: Show = (element, width, height) => {
    aspect.value = width / height
    if (element.parentNode !== frame.value) frame.value?.replaceChildren(element)
  }

  function say(next: PictureState) {
    state.value = next
    // An old picture must not come back under a new state.
    if (next === 'lost') frame.value?.replaceChildren()
  }

  // By what it is made of: the same camera may come again as another object.
  watch(
    [() => JSON.stringify(camera()), seen, frame],
    ([, isSeen, element], _, onCleanup) => {
      if (!isSeen || !element) return
      say('opening')
      element.replaceChildren()
      onCleanup(supervise(sourceOf(camera(), show), say))
    },
    { immediate: true, flush: 'post' },
  )

  return { state, aspect }
}
