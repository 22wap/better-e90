import type { DeviceCommandName, DeviceCommands, DeviceState, DeviceTopic } from '@e90/protocol'
import { inject, readonly, ref, shallowRef, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import type { Link, LinkIdentity, LinkStatus } from '../link/link'
import { createPlayer } from './player'

export type DeviceLink = Link<Partial<DeviceState>, DeviceCommands>

export type Device = {
  status: Readonly<Ref<LinkStatus>>
  identity: Readonly<Ref<LinkIdentity | null>>
  /** null: the head unit does not offer it right now. */
  topic<T extends DeviceTopic>(topic: T): Readonly<ShallowRef<DeviceState[T]>>
  player: ReturnType<typeof createPlayer>
  send: DeviceLink['send']
  /** Where the head unit answers, for what it serves by relative addresses. */
  address: string
  /** Resolves with the first answer of the head unit. */
  ready: Promise<void>
  close(): void
}

export function createDevice(link: DeviceLink, address = ''): Device {
  const status = ref<LinkStatus>('connecting')
  const identity = shallowRef<LinkIdentity | null>(null)
  const topics: { [T in DeviceTopic]: ShallowRef<DeviceState[T]> } = {
    position: shallowRef(null),
    media: shallowRef(null),
    bluetooth: shallowRef(null),
    projection: shallowRef(null),
    wifi: shallowRef(null),
    display: shallowRef(null),
    system: shallowRef(null),
    rearCamera: shallowRef(null),
  }

  const { promise: ready, resolve: setReady } = Promise.withResolvers<void>()

  function apply(state: Partial<DeviceState>) {
    setReady()
    for (const topic of Object.keys(state) as DeviceTopic[]) if (Object.hasOwn(topics, topic)) topics[topic].value = state[topic] ?? null
  }

  const close = link.open({
    values: apply,
    identity: next => (identity.value = next),
    status(next) {
      status.value = next
      if (next !== 'online') for (const topic of Object.values(topics)) topic.value = null
    },
  })

  return { status: readonly(status), identity, topic: topic => topics[topic], player: createPlayer(topics.media, link.send), send: link.send, address, ready, close }
}

export const deviceKey: InjectionKey<Device> = Symbol('device')

export function useDevice(): Device {
  const device = inject(deviceKey)
  if (!device) throw new Error('No device provided: call app.provide(deviceKey, createDevice(link))')
  return device
}

/** One action of the head unit. Its promise always resolves, with the reason when refused. */
export function useDeviceCommand<N extends DeviceCommandName>(name: N) {
  const { send } = useDevice()
  return (args: DeviceCommands[N]) => send(name, args)
}
