import { inject } from 'vue'
import { navigationKey } from './types'

export * from './types'
export { createNavigation } from './navigation'

export function useNavigation() {
  const navigation = inject(navigationKey)
  if (!navigation) throw new Error('No navigation provided')
  return navigation
}
