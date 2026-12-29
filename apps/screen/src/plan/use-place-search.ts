import { usePosition } from '../device'
import { useNavigation, type Place } from '../navigation'
import { createPlaceSearch } from './place-search'

export function usePlaceSearch(pick: (place: Place) => void) {
  const { find } = useNavigation()
  const { position } = usePosition()
  return createPlaceSearch((text, signal) => {
    const here = position.value
    return find(text, here && [here.longitude, here.latitude], signal)
  }, pick)
}
