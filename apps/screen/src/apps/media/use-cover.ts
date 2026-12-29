import { computed } from 'vue'
import { useMedia } from '../../device'
import { useSpotify } from '../../spotify/spotify'

/** The cover of the head unit, or else Spotify's when it is surely the same song. */
export function useCover() {
  const { media } = useMedia()
  const { current } = useSpotify()
  return computed(() => media.value?.cover ?? current.value?.cover ?? null)
}
