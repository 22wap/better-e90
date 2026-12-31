import type { AnyValue, SignalValues } from '@e90/protocol'
import { CAR } from '../../src/engine/surroundings'
import type { SimulatorMessage } from '../../src/server/control'
import type { Send } from './connection'
import { byId, press, setText } from './dom'
import { formatNumber } from './format'
import type { Spot } from './places'
import roads from './roads.json'

type Surroundings = Extract<SimulatorMessage, { type: 'state' }>['surroundings']
type Car = { time: number; signals: SignalValues; inputs: Record<string, AnyValue>; pace: number; scenario: string | null; surroundings: Surroundings }
type Step = (car: Car) => boolean
type Action = (element: HTMLElement) => Promise<void> | void

/** Simulated seconds. */
const PATIENCE = 30
/** A traffic jam, over and over: km/h, then seconds at that speed. */
const JAM = [
  { speed: 15, seconds: 5 },
  { speed: 0, seconds: 6 },
  { speed: 8, seconds: 3 },
  { speed: 0, seconds: 4 },
  { speed: 12, seconds: 9 },
  { speed: 0, seconds: 10 },
]

/** km/h asked for: slipping the clutch, the driver goes one above. */
const MANOEUVRE_SPEED = 3
/** Metres left behind the car, then in front of it, one small step after the other. */
const WALL_GAP = 0.3
const QUEUE_GAPS = [1.7, 0.9, 0.45]
const PARALLEL_PARKING = '17-creneau'

const isOn = ({ signals }: Car) =>
  signals['power.terminal'] === 'on' && (signals['engine.state'] === 'running' || signals['engine.stopStartActive'])
const isStanding = ({ signals }: Car) => signals['drive.speed'] === 0
const isUnlocked = ({ signals }: Car) => signals['body.lock'] === 'unlocked'
const isRaining = ({ inputs }: Car) => (inputs['environment.rain'] as number) > 0
const isNight = ({ signals }: Car) => signals['environment.night']
const isInReverse = ({ signals }: Car) => signals['drive.reverse']
const aim = ({ inputs }: Car) => (inputs['drive.autopilot'] ? (inputs['drive.targetSpeed'] as number) : 0)

/** Metres before the bumper, for a car that has not turned since the scene was laid. */
const roomBehind = ({ surroundings: { pose, obstacles } }: Car) =>
  pose.y - CAR.rearOverhang - Math.max(...obstacles.flatMap(({ corners }) => corners.map(([, y]) => y)))
const roomAhead = ({ surroundings: { pose, obstacles } }: Car) =>
  Math.min(...obstacles.flatMap(({ corners }) => corners.map(([, y]) => y))) - pose.y - (CAR.length - CAR.rearOverhang)

/** Metres the virtual driver needs, from the moment he is told to stop. */
function stoppingDistance({ signals }: Car) {
  const speed = signals['drive.speed'] / 3.6
  return speed * 0.3 + speed ** 2 / 1.7
}

function describe(car: Car) {
  const { signals } = car
  const speed = signals['drive.speed']
  if (speed > 0) {
    const target = aim(car)
    const goal = isOn(car) && target > 0 && Math.abs(target - speed) > 2 ? `, vers ${target} km/h` : ''
    return `la voiture ${signals['drive.reverse'] ? 'recule' : 'roule'} à ${formatNumber(speed, 1)} km/h${goal}`
  }
  if (signals['engine.state'] === 'running') return `à l’arrêt, moteur en marche${signals['drive.reverse'] ? ', marche arrière' : ''}`
  if (signals['engine.stopStartActive']) return 'à l’arrêt, moteur coupé par le stop-start'
  if (!signals['power.awake']) return 'la voiture dort'
  if (signals['power.terminal'] === 'on') return 'contact mis, moteur coupé'
  return isUnlocked(car) ? 'voiture déverrouillée, moteur coupé' : 'voiture verrouillée, moteur coupé'
}

/** A newer action took over: the older one ends without a word. */
class Replaced extends Error {}

/** One button for what a driver does in several gestures, each waiting for the car to have done the one before. */
export function quickActions(send: Send) {
  const containers = [byId('quick'), byId('manoeuvres')]
  const status = byId('quickStatus')
  const buttons = containers.flatMap(container => [...container.querySelectorAll('button')])
  const button = (name: string) => buttons.find(({ dataset }) => dataset.action === name)!
  let car: Car | null = null
  let run = 0
  let doing = ''
  let failure = ''
  let busy: HTMLElement | null = null
  let waiting: { done: Step; deadline: number; resolve(): void; reject(error: Error): void } | null = null

  const input = (values: Record<string, AnyValue>) => {
    for (const [path, value] of Object.entries(values)) send({ type: 'input', path, value })
  }

  const until = (what: string, done: Step) =>
    new Promise<void>((resolve, reject) => {
      if (done(car!)) return resolve()
      doing = what
      waiting = { done, deadline: car!.time + PATIENCE, resolve, reject }
    })

  const pause = (what: string, seconds: number) => {
    const end = car!.time + seconds
    return until(what, ({ time }) => time >= end)
  }

  const cancel = () => {
    run++
    waiting?.reject(new Replaced())
    waiting = null
    doing = ''
    failure = ''
    busy?.classList.remove('busy')
    busy = null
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

  /** Everything shut and the engine running. A car already rolling keeps what was opened on purpose. */
  const getReady = async () => {
    if (isStanding(car!)) {
      input({
        'body.doorFrontLeft': false,
        'body.doorFrontRight': false,
        'body.doorRearLeft': false,
        'body.doorRearRight': false,
        'body.boot': false,
        'body.bonnet': false,
      })
    }
    await startEngine()
  }

  const drive = async (speed: number) => {
    await getReady()
    handOver(speed)
    await until('Départ', now => !isStanding(now))
  }

  /** Never ends by itself: the next action takes over. */
  const crawl = async () => {
    await getReady()
    for (;;) {
      for (const { speed, seconds } of JAM) {
        const what = speed ? `Bouchon, on avance à ${speed} km/h` : 'Bouchon, on s’arrête'
        handOver(speed)
        await until(what, now => (speed ? now.signals['drive.speed'] >= speed - 2 : isStanding(now)))
        await pause(what, seconds)
      }
    }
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

  const park = async () => {
    await switchOff('out')
    input({ 'body.beltDriver': false })
  }

  /** What stood around the car stays where it was. */
  const moveTo = ({ road }: Spot) => {
    input({ 'parking.scene': 'clear' })
    const [longitude, latitude] = road[0]!
    send({ type: 'headUnit', action: { do: 'moveTo', longitude, latitude, road } })
  }

  /** Around the car where it stands now, even when the same scene was already there. */
  const lay = async (scene: 'wall' | 'queue') => {
    input({ 'parking.scene': 'clear' })
    await until('Mise en place', ({ surroundings }) => !surroundings.obstacles.length)
    input({ 'parking.scene': scene })
    await until('Mise en place', ({ surroundings }) => surroundings.obstacles.length > 0)
  }

  const getReadyToManoeuvre = async () => {
    await getReady()
    await stop()
    // Ten looks a second: enough to stop in time, but not five times faster.
    send({ type: 'pace', factor: 1 })
  }

  const engageReverse = (targetSpeed: number) => {
    handOver(targetSpeed)
    input({ 'drive.gear': 'R' })
  }

  const backToWall = async () => {
    await getReadyToManoeuvre()
    await lay('wall')
    engageReverse(MANOEUVRE_SPEED)
    await until('Recul vers le mur', now => roomBehind(now) - stoppingDistance(now) <= WALL_GAP)
    engageReverse(0)
    await until('Arrêt devant le mur', isStanding)
  }

  const creep = async () => {
    await getReadyToManoeuvre()
    await lay('queue')
    for (const gap of QUEUE_GAPS) {
      handOver(MANOEUVRE_SPEED)
      await until('Bouchon serré, on avance', now => roomAhead(now) - stoppingDistance(now) <= gap)
      handOver(0)
      await until('Bouchon serré, on s’arrête', isStanding)
      if (gap !== QUEUE_GAPS.at(-1)) await pause('Bouchon serré, on attend', 3)
    }
  }

  const reverse = async () => {
    if (isInReverse(car!)) {
      await stop()
      handOver(0)
      return until('Point mort', now => !isInReverse(now))
    }
    await getReady()
    await stop()
    engageReverse(0)
    await until('Marche arrière', isInReverse)
  }

  const actions: Record<string, Action> = {
    lock: () => (isUnlocked(car!) ? lock() : unlock()),
    engine: () => (isOn(car!) ? switchOff('accessory') : startEngine()),
    drive: ({ dataset }) => drive(Number(dataset.speed)),
    traffic: crawl,
    stop,
    park,
    camera: () => {
      moveTo({ road: roads.cameraNear as Spot['road'] })
      return drive(80)
    },
    wall: backToWall,
    parallel: () => send({ type: 'play', scenario: PARALLEL_PARKING }),
    queue: creep,
    reverse,
  }
  /** The weather changes without disturbing the driver. */
  const weather: Record<string, () => void> = {
    rain: () =>
      input(isRaining(car!) ? { 'environment.rain': 0, 'environment.wiperLever': 'off' } : { 'environment.rain': 60, 'environment.wiperLever': 'auto' }),
    night: () =>
      input(isNight(car!) ? { 'environment.brightness': 80, 'environment.sun': 40 } : { 'environment.brightness': 5, 'environment.sun': 0 }),
  }

  async function start(element: HTMLElement, action: Action) {
    cancel()
    const mine = run
    // A scenario would keep moving the same handles, and nothing ever happens while the time is paused.
    if (car!.scenario) send({ type: 'stop' })
    if (car!.pace === 0) send({ type: 'pace', factor: 1 })
    busy = element
    busy.classList.add('busy')
    try {
      await action(element)
    } catch (error) {
      if (!(error instanceof Replaced)) failure = (error as Error).message
    }
    if (mine !== run) return
    doing = ''
    busy = null
    element.classList.remove('busy')
  }

  for (const element of buttons) {
    const name = element.dataset.action!
    element.addEventListener('click', () => {
      if (!car) return
      if (weather[name]) weather[name]()
      else void start(element, actions[name]!)
    })
  }

  return {
    /** Parked there, so that the next start is a new trip, or on its way at once. */
    place(element: HTMLElement, spot: Spot) {
      if (!car) return
      void start(element, async () => {
        if (spot.speed) {
          moveTo(spot)
          return drive(spot.speed)
        }
        input({ 'drive.autopilot': false, 'drive.throttle': 0, 'drive.brake': 100 })
        await until('Freinage', isStanding)
        input({ 'drive.targetSpeed': 0, 'drive.brake': 0 })
        await park()
        moveTo(spot)
      })
    },
    update(now: Car) {
      // A scenario takes the car over, and a car that was reset has nothing left to finish.
      if (car && (now.time < car.time || (now.scenario && now.scenario !== car.scenario))) cancel()
      car = now
      if (waiting && (waiting.done(now) || now.time > waiting.deadline)) {
        const { done, resolve, reject } = waiting
        waiting = null
        if (done(now)) resolve()
        else reject(new Error(`${doing} : la voiture n’y arrive pas`))
      }
      setText(status, failure || (doing ? `${doing}…` : describe(now)))
      status.classList.toggle('failed', !!failure)
      setText(button('lock'), isUnlocked(now) ? 'Verrouiller' : 'Déverrouiller')
      button('lock').disabled = !isStanding(now)
      setText(button('engine'), isOn(now) ? 'Couper le moteur' : 'Démarrer le moteur')
      press(button('engine'), isOn(now))
      press(button('traffic'), button('traffic') === busy)
      press(button('parallel'), now.scenario === PARALLEL_PARKING)
      setText(button('reverse'), isInReverse(now) ? 'Repasser au point mort' : 'Passer la marche arrière')
      press(button('reverse'), isInReverse(now))
      press(button('rain'), isRaining(now))
      press(button('night'), isNight(now))
      for (const element of buttons) {
        if (element.dataset.speed) press(element, isOn(now) && aim(now) === Number(element.dataset.speed))
      }
    },
  }
}
