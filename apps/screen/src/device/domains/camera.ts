import type { RearCamera } from '@e90/protocol'
import { computed } from 'vue'
import { useDevice } from '../device'

/** The reversing camera of the head unit, null without one this page can show. The address of a stream is whole. */
export function useRearCamera() {
  const { address, status, topic } = useDevice()
  const told = topic('rearCamera')
  return {
    /** The last one told stands while the head unit is silent: the picture must not go in the middle of a manoeuvre. */
    camera: computed<RearCamera | null>(before => {
      if (status.value !== 'online') return before ?? null
      const camera = told.value
      if (camera?.kind !== 'stream') return camera
      const base = address.replace(/^ws/, 'http') || undefined
      return URL.canParse(camera.address, base) ? { ...camera, address: new URL(camera.address, base).href } : null
    }),
  }
}
