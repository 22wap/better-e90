import { computed } from 'vue'
import { useDevice, useDeviceCommand } from '../device'

export function useDisplay() {
  const display = useDevice().topic('display')
  const setBrightness = useDeviceCommand('display.setBrightness')
  const turn = useDeviceCommand('display.turn')
  return {
    /** Lit unless the head unit says otherwise: a lost link must not black the screen out. */
    on: computed(() => display.value?.on ?? true),
    brightness: computed(() => display.value?.brightness ?? null),
    setBrightness: (brightness: number) => setBrightness({ brightness }),
    turn: (on: boolean) => turn({ on }),
  }
}
