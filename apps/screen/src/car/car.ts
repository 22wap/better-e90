import { signalKeys, type CommandArgs, type CommandName, type SignalKey, type SignalPatch, type SignalValue } from '@e90/protocol'
import { inject, readonly, ref, shallowRef, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import type { Link, LinkIdentity, LinkStatus } from '../link/link'

/** null: the car is not giving this value right now (asleep, ignition off, link lost, not fitted). */
export type SignalRef<K extends SignalKey> = Readonly<ShallowRef<SignalValue<K> | null>>

export type CarCommands = { [N in CommandName]: CommandArgs<N> }
export type CarLink = Link<SignalPatch, CarCommands>

export type Car = {
  status: Readonly<Ref<LinkStatus>>
  /** Who is answering, null before the first contact. */
  identity: Readonly<Ref<LinkIdentity | null>>
  signal<K extends SignalKey>(key: K): SignalRef<K>
  send: CarLink['send']
  ping: CarLink['ping']
  /** When values last came in, on the clock of `performance.now()`. */
  lastValueAt(): number | null
  close(): void
}

export function createCar(link: CarLink): Car {
  const status = ref<LinkStatus>('connecting')
  const identity = shallowRef<LinkIdentity | null>(null)
  const refs = Object.fromEntries(signalKeys.map(key => [key, shallowRef(null)])) as unknown as { [K in SignalKey]: ShallowRef<SignalValue<K> | null> }

  let lastValueAt: number | null = null

  function apply(values: SignalPatch) {
    lastValueAt = performance.now()
    // A box newer than this screen may send signals we do not know: skip them.
    for (const key of Object.keys(values) as SignalKey[]) if (Object.hasOwn(refs, key)) refs[key].value = values[key] ?? null
  }

  const close = link.open({
    values: apply,
    identity: next => (identity.value = next),
    status(next) {
      status.value = next
      if (next !== 'online') for (const key of signalKeys) refs[key].value = null
    },
  })

  return { status: readonly(status), identity, signal: key => refs[key] as SignalRef<typeof key>, send: link.send, ping: link.ping, lastValueAt: () => lastValueAt, close }
}

export const carKey: InjectionKey<Car> = Symbol('car')

export function useCar(): Car {
  const car = inject(carKey)
  if (!car) throw new Error('No car provided: call app.provide(carKey, createCar(link))')
  return car
}

/** One live value. Domain composables build on this: views should prefer those. */
export const useSignal = <K extends SignalKey>(key: K): SignalRef<K> => useCar().signal(key)

/** One action. Its promise always resolves, with the reason when the car refuses: the control that asked shows it. */
export function useCommand<N extends CommandName>(name: N) {
  const { send } = useCar()
  return (args: CarCommands[N]) => send(name, args)
}
