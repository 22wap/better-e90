import type { RearCamera } from '@e90/protocol'

/** The reversing camera plugged into the head unit. */
export class Camera {
  current: RearCamera | null = { kind: 'stream', address: '/camera' }

  plug(plugged: boolean) {
    this.current = plugged ? { kind: 'stream', address: '/camera' } : null
  }
}
