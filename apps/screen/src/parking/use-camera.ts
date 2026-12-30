import type { RearCamera } from '@e90/protocol'
import { computed } from 'vue'
import { useRearCamera } from '../device'
import { usePreferences } from '../preferences/preferences'

/** The camera to show: the one whose address the driver gave, otherwise the one of the head unit. null without any. */
export function useCamera() {
  const { camera } = useRearCamera()
  const preferences = usePreferences()
  return computed((): RearCamera | null => (URL.canParse(preferences.cameraAddress) ? { kind: 'stream', address: preferences.cameraAddress } : camera.value))
}
