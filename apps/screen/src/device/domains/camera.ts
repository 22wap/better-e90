import { computed } from 'vue'
import { useDevice } from '../device'

/** The reversing camera of the head unit, null without one this page can show. The address of a stream is whole. */
export function useRearCamera() {
  const device = useDevice()
  const topic = device.topic('rearCamera')
  return {
    camera: computed(() => {
      const camera = topic.value
      if (camera?.kind !== 'stream') return camera
      const base = device.address.replace(/^ws/, 'http') || undefined
      return URL.canParse(camera.address, base) ? { ...camera, address: new URL(camera.address, base).href } : null
    }),
  }
}
