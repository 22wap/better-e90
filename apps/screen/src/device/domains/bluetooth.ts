import { computed } from 'vue'
import { useDevice, useDeviceCommand } from '../device'

export function useBluetooth() {
  const bluetooth = useDevice().topic('bluetooth')
  const setEnabled = useDeviceCommand('bluetooth.setEnabled')
  const setVisible = useDeviceCommand('bluetooth.setVisible')
  const search = useDeviceCommand('bluetooth.search')
  const pair = useDeviceCommand('bluetooth.pair')
  const answerPairing = useDeviceCommand('bluetooth.answerPairing')
  const connect = useDeviceCommand('bluetooth.connect')
  const disconnect = useDeviceCommand('bluetooth.disconnect')
  const forget = useDeviceCommand('bluetooth.forget')
  return {
    bluetooth,
    phone: computed(() => bluetooth.value?.devices.find(({ kind, connected }) => kind === 'phone' && connected) ?? null),
    setEnabled: (enabled: boolean) => setEnabled({ enabled }),
    setVisible: (visible: boolean) => setVisible({ visible }),
    search: () => search({}),
    pair: (id: string) => pair({ id }),
    answerPairing: (accept: boolean) => answerPairing({ accept }),
    connect: (id: string) => connect({ id }),
    disconnect: (id: string) => disconnect({ id }),
    forget: (id: string) => forget({ id }),
  }
}
