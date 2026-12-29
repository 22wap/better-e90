import { computed, shallowRef, watch } from 'vue'
import { useMedia } from '../../device'
import { useSpotify } from '../../spotify/spotify'

/** The phone sends the title first and the cover a little later: until then the one before stays, rather than an empty square. */
const PATIENCE_MS = 1500

/** The cover of the head unit, or else Spotify's when it is surely the same song. */
export function useCover() {
  const { media } = useMedia()
  const { current } = useSpotify()
  const given = computed(() => media.value?.cover ?? current.value?.cover ?? null)
  const cover = shallowRef(given.value)
  watch(given, (next, _, onCleanup) => {
    if (next || !media.value) {
      cover.value = next
      return
    }
    const patience = setTimeout(() => (cover.value = null), PATIENCE_MS)
    onCleanup(() => clearTimeout(patience))
  })
  return cover
}
