import { NOTHING_NEAR, type AnyValue, type SignalKey, type SignalValues } from '@e90/protocol'
import { CAR, type Obstacle, type Pose } from '../../src/engine/surroundings'
import type { SimulatorMessage } from '../../src/server/control'
import type { Send } from './connection'
import { byId, press, setText } from './dom'

type State = Extract<SimulatorMessage, { type: 'state' }>
type Car = { signals: SignalValues; inputs: Record<string, AnyValue> } & Pick<State, 'surroundings' | 'headUnit'>

const SVG = 'http://www.w3.org/2000/svg'
/** Metres from the rear axle to the middle of the car. */
const MIDDLE = CAR.length / 2 - CAR.rearOverhang

const sensors = (side: 'rear' | 'front') => ['Left', 'LeftMid', 'RightMid', 'Right'].map(place => `parking.${side}${place}` as SignalKey)
const rear = sensors('rear')
const front = sensors('front')

function describe(signals: SignalValues, keys: SignalKey[], fitted: boolean) {
  if (!fitted) return 'pas de capteur'
  const nearest = Math.min(...keys.map(key => signals[key] as number))
  // Too close to measure: the sensor only says that something is there.
  if (nearest === 0) return 'moins de 20 cm'
  return nearest === NOTHING_NEAR ? 'rien' : `${Math.round(nearest)} cm`
}

/** The car among what stands around it, seen from above. The car stays in the middle and turns, the ground slides under it. */
function drawing() {
  const ground = byId('parkingGround')
  const car = byId('parkingCar')
  let laid = ''
  let placed = ''

  return ({ obstacles, pose }: { obstacles: readonly Obstacle[]; pose: Pose }) => {
    const shapes = JSON.stringify(obstacles)
    if (shapes !== laid) {
      laid = shapes
      ground.replaceChildren(
        ...obstacles.map(({ kind, corners }) => {
          const shape = document.createElementNS(SVG, 'polygon')
          shape.setAttribute('class', kind)
          shape.setAttribute('points', corners.map(([x, y]) => `${x},${-y}`).join(' '))
          return shape
        }),
      )
    }
    // With nothing around, which way it turned since tells nothing.
    const { x, y, heading } = obstacles.length ? pose : { x: 0, y: 0, heading: 0 }
    const place = [-(x - Math.sin(heading) * MIDDLE), y + Math.cos(heading) * MIDDLE, (-heading * 180) / Math.PI].map(value => value.toFixed(2))
    if (place.join() === placed) return
    placed = place.join()
    ground.setAttribute('transform', `translate(${place[0]} ${place[1]})`)
    car.setAttribute('transform', `rotate(${place[2]})`)
  }
}

/** What stands around the car, and what it has to see it. The manoeuvres are among the quick actions. */
export function parkingCorner(send: Send) {
  const draw = drawing()
  const buttons = (id: string) => [...byId(id).querySelectorAll('button')]
  const scenes = buttons('scenes')
  const fittings = buttons('fittings')
  const cameras = buttons('cameras')
  const input = (path: string, value: AnyValue) => send({ type: 'input', path, value })
  let current: AnyValue = 'clear'
  /** Chosen again: laid anew, around where the car now stands, once the ground is clear. */
  let again: string | null = null

  for (const button of scenes) {
    const scene = button.dataset.scene!
    button.addEventListener('click', () => {
      again = scene === current && scene !== 'clear' ? scene : null
      input('parking.scene', again ? 'clear' : scene)
    })
  }
  for (const button of fittings) button.addEventListener('click', () => input('parking.fitted', button.dataset.fitted!))
  for (const button of cameras) {
    const { camera } = button.dataset
    button.addEventListener('click', () =>
      send({ type: 'headUnit', action: { do: 'camera', plugged: camera !== 'unplugged', frozen: camera === 'frozen' } }),
    )
  }

  return {
    update({ signals, inputs, surroundings, headUnit }: Car) {
      current = inputs['parking.scene']!
      if (again && !surroundings.obstacles.length) {
        input('parking.scene', again)
        again = null
      }
      for (const button of scenes) press(button, button.dataset.scene === current)
      const fitted = inputs['parking.fitted']
      for (const button of fittings) press(button, button.dataset.fitted === fitted)
      const camera = !headUnit.rearCamera ? 'unplugged' : headUnit.cameraFrozen ? 'frozen' : 'live'
      for (const button of cameras) press(button, button.dataset.camera === camera)
      draw(surroundings)
      setText(byId('nearestFront'), describe(signals, front, fitted === 'both'))
      setText(byId('nearestRear'), describe(signals, rear, fitted !== 'none'))
    },
  }
}
