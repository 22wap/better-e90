import { computed } from 'vue'
import { useDevice, useDeviceCommand } from '../device'

export function useWifi() {
  const wifi = useDevice().topic('wifi')
  const setEnabled = useDeviceCommand('wifi.setEnabled')
  const search = useDeviceCommand('wifi.search')
  const connect = useDeviceCommand('wifi.connect')
  const forget = useDeviceCommand('wifi.forget')
  return {
    wifi,
    network: computed(() => wifi.value?.networks.find(({ connected }) => connected) ?? null),
    setEnabled: (enabled: boolean) => setEnabled({ enabled }),
    search: () => search({}),
    connect: (name: string, password?: string) => connect({ name, password }),
    forget: (name: string) => forget({ name }),
  }
}
