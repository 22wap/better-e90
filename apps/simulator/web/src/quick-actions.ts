import type { AnyValue, SignalValues } from '@e90/protocol'
import type { Send } from './connection'
import { byId, press, setText } from './dom'
import { formatNumber } from './format'

type Car = { signals: SignalValues; inputs: Record<string, AnyValue>; pace: number; scenario: string | null }
type Step = (car: Car) => boolean

const PATIENCE_MS = 30_000

const isOn = ({ signals }: Car) =>
  signals['power.terminal'] === 'on' && (signals['engine.state'] === 'running' || signals['engine.stopStartActive'])
const isStanding = ({ signals }: Car) => signals['drive.speed'] === 0
const isUnlocked = ({ signals }: Car) => signals['body.lock'] === 'unlocked'
const isRaining = ({ inputs }: Car) => (inputs['environment.rain'] as number) > 0
const isNight = ({ signals }: Car) => signals['environment.night']
const aim = ({ inputs }: Car) => (inputs['drive.autopilot'] ? (inputs['drive.targetSpeed'] as number) : 0)

function describe(car: Car) {
  const { signals } = car
  const speed = signals['drive.speed']
  if (speed > 0) {
    const target = aim(car)
    const goal = isOn(car) && target > 0 && Math.abs(target - speed) > 2 ? `, vers ${target} km/h` : ''
    return `la voiture roule à ${formatNumber(speed, 1)} km/h${goal}`
  }
  if (signals['engine.state'] === 'running') return 'à l’arrêt, moteur en marche'
  if (signals['engine.stopStartActive']) return 'à l’arrêt, moteur coupé par le stop-start'
  if (!signals['power.awake']) return 'la voiture dort'
  if (signals['power.terminal'] === 'on') return 'contact mis, moteur coupé'
  return isUnlocked(car) ? 'voiture déverrouillée, moteur coupé' : 'voiture verrouillée, moteur coupé'
}

/** A newer action took over: the older one ends without a word. */
class Replaced extends Error {}

/** One button for what a driver does in several gestures, each waiting for the car to have done the one before. */
export function quickActions(send: Send) {
  const container = byId('quick')
  const status = byId('quickStatus')
  const buttons = [...container.querySelectorAll<HTMLButtonElement>('button')]
  const button = (name: string) => buttons.find(({ dataset }) => dataset.action === name)!
  let car: Car | null = null
  let run = 0
  let doing = ''
  let failure = ''
  let waiting: { done: Step; resolve(): void; reject(error: Error): void } | null = null

  const input = (values: Record<string, AnyValue>) => {
    for (const [path, value] of Object.entries(values)) send({ type: 'input', path, value })
  }

  const until = (what: string, done: Step) =>
    new Promise<void>((resolve, reject) => {
      if (done(car!)) return resolve()
      doing = what
      const timer = setTimeout(() => waiting?.reject(new Error(`${what} : la voiture n’y arrive pas`)), PATIENCE_MS)
      waiting = {
        done,
        resolve: () => (clearTimeout(timer), resolve()),
        reject: error => (clearTimeout(timer), reject(error)),
      }
    })

  const cancel = () => {
    run++
    waiting?.reject(new Replaced())
    waiting = null
    doing = ''
    failure = ''
    for (const element of buttons) element.classList.remove('busy')
  }

  /** The car ignores its remote while a key is in the slot. */
  const unlock = async () => {
    if (isUnlocked(car!)) return
    if (car!.signals['power.terminal'] === 'off') input({ 'body.keyBattery': 'good', 'body.remote': 'unlock' })
    else send({ type: 'command', name: 'body.lock', args: { action: 'unlock' } })
    await until('Déverrouillage', isUnlocked)
  }

  const lock = async () => {
    // The car refuses to lock the driver out.
    input({ 'body.doorFrontLeft': false, 'body.doorFrontRight': false })
    if (car!.signals['power.terminal'] === 'off') input({ 'body.keyBattery': 'good', 'body.remote': 'lock' })
    else send({ type: 'command', name: 'body.lock', args: { action: 'lock' } })
    await until('Verrouillage', now => !isUnlocked(now))
  }

  const startEngine = async () => {
    if (isOn(car!)) return
    if (isStanding(car!) && car!.signals['power.terminal'] === 'off') await unlock()
    input({ 'body.beltDriver': true, 'power.key': 'on' })
    await until('Contact', now => now.signals['power.terminal'] === 'on')
    input({ 'power.key': 'start' })
    try {
      await until('Démarrage du moteur', isOn)
    } catch (error) {
      if (!(error instanceof Replaced)) input({ 'power.key': 'on' })
      throw error
    }
  }

  /** Hands and feet off, or they would work against the virtual driver. */
  const handOver = (targetSpeed: number) =>
    input({
      'drive.throttle': 0,
      'drive.brake': 0,
      'drive.clutch': false,
      'drive.steering': 0,
      'drive.cruise': false,
      'drive.autoShift': true,
      ...(car!.inputs['drive.gear'] === 'R' && { 'drive.gear': 'N' }),
      'drive.targetSpeed': targetSpeed,
      'drive.autopilot': true,
    })

  const drive = async (speed: number) => {
    input({
      'body.doorFrontLeft': false,
      'body.doorFrontRight': false,
      'body.doorRearLeft': false,
      'body.doorRearRight': false,
      'body.boot': false,
      'body.bonnet': false,
    })
    await startEngine()
    handOver(speed)
    await until('Départ', now => !isStanding(now))
  }

  const stop = async () => {
    if (isStanding(car!) && aim(car!) === 0) return
    handOver(0)
    // The virtual driver leaves with the key.
    if (car!.signals['power.terminal'] === 'off') input({ 'drive.brake': 40 })
    await until('Freinage', isStanding)
    input({ 'drive.brake': 0 })
  }

  const switchOff = async (key: 'accessory' | 'out') => {
    await stop()
    input({ 'drive.handbrake': true, 'drive.autopilot': false, 'power.key': key })
    await until('Arrêt du moteur', now => now.signals['engine.state'] === 'stopped' && !now.signals['engine.stopStartActive'])
  }

  const door = async () => {
    const open = !car!.inputs['body.doorFrontLeft']
    // Forcing a door from outside would set the alarm off.
    if (open && car!.signals['body.lock'] === 'secured') await unlock()
    input({ 'body.doorFrontLeft': open })
  }

  const actions: Record<string, (element: HTMLElement) => Promise<void> | void> = {
    lock: () => (isUnlocked(car!) ? lock() : unlock()),
    engine: () => (isOn(car!) ? switchOff('accessory') : startEngine()),
    drive: ({ dataset }) => drive(Number(dataset.speed)),
    stop,
    park: async () => {
      await switchOff('out')
      input({ 'body.beltDriver': false })
    },
    door,
  }
  /** The weather changes without disturbing the driver. */
  const weather: Record<string, () => void> = {
    rain: () =>
      input(isRaining(car!) ? { 'environment.rain': 0, 'environment.wiperLever': 'off' } : { 'environment.rain': 60, 'environment.wiperLever': 'auto' }),
    night: () =>
      input(isNight(car!) ? { 'environment.brightness': 80, 'environment.sun': 40 } : { 'environment.brightness': 5, 'environment.sun': 0 }),
  }

  async function start(element: HTMLElement, action: (element: HTMLElement) => Promise<void> | void) {
    cancel()
    const mine = run
    // A scenario would keep moving the same handles, and nothing ever happens while the time is paused.
    if (car!.scenario) send({ type: 'stop' })
    if (car!.pace === 0) send({ type: 'pace', factor: 1 })
    element.classList.add('busy')
    try {
      await action(element)
    } catch (error) {
      if (!(error instanceof Replaced)) failure = (error as Error).message
    }
    if (mine !== run) return
    doing = ''
    element.classList.remove('busy')
  }

  container.addEventListener('click', event => {
    const element = (event.target as HTMLElement).closest('button')
    const name = element?.dataset.action
    if (!element || !name || !car) return
    if (weather[name]) weather[name]()
    else void start(element, actions[name]!)
  })

  return {
    cancel,
    update(now: Car) {
      if (now.scenario && car && now.scenario !== car.scenario) cancel()
      car = now
      if (waiting?.done(now)) {
        const { resolve } = waiting
        waiting = null
        resolve()
      }
      setText(status, failure || (doing ? `${doing}…` : describe(now)))
      status.classList.toggle('failed', !!failure)
      setText(button('lock'), isUnlocked(now) ? 'Verrouiller' : 'Déverrouiller')
      button('lock').disabled = !isStanding(now)
      setText(button('engine'), isOn(now) ? 'Couper le moteur' : 'Démarrer le moteur')
      press(button('engine'), isOn(now))
      setText(button('door'), now.inputs['body.doorFrontLeft'] ? 'Fermer la porte' : 'Ouvrir la porte')
      press(button('door'), !!now.inputs['body.doorFrontLeft'])
      press(button('rain'), isRaining(now))
      press(button('night'), isNight(now))
      for (const element of buttons) {
        if (element.dataset.speed) press(element, isOn(now) && aim(now) === Number(element.dataset.speed))
      }
    },
  }
}
