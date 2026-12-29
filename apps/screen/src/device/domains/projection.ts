import { computed } from 'vue'
import { useDevice, useDeviceCommand } from '../device'

const names = { carplay: 'Apple CarPlay', androidAuto: 'Android Auto' }

/** The phone's own screen, for the drivers who want it: an app of the head unit draws it over ours. */
export function useProjection() {
  const projection = useDevice().topic('projection')
  const open = useDeviceCommand('projection.open')
  const close = useDeviceCommand('projection.close')
  const kind = computed(() => projection.value?.available ?? null)
  return {
    /** null when the connected phone has nothing to offer. */
    kind,
    name: computed(() => kind.value && names[kind.value]),
    shown: computed(() => projection.value?.open === true),
    open: () => open({}),
    close: () => close({}),
  }
}
