import { useDevice, useDeviceCommand } from '../device'

export function usePosition() {
  return { position: useDevice().topic('position'), followRoute: useDeviceCommand('position.followRoute') }
}
