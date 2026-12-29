import { signals, type SignalValue } from '@e90/protocol'

export type Gear = SignalValue<'drive.gear'>

/** 318d sedan, manual, sheet valid from 03/2009. */
const FINAL_DRIVE = 3.071
/** From the gearbox input to the rear wheels. */
export const ratios: Readonly<Record<Gear, number>> = {
  N: 0,
  R: -3.187 * FINAL_DRIVE,
  '1': 4.002 * FINAL_DRIVE,
  '2': 2.108 * FINAL_DRIVE,
  '3': 1.38 * FINAL_DRIVE,
  '4': 1 * FINAL_DRIVE,
  '5': 0.78 * FINAL_DRIVE,
  '6': 0.645 * FINAL_DRIVE,
}
export const gears = signals['drive.gear'].options
export const forwardGears = ['1', '2', '3', '4', '5', '6'] as const satisfies readonly Gear[]

/** Metres, 205/55 R16 under load. */
export const WHEEL_RADIUS = 0.312
export const DRIVELINE_EFFICIENCY = 0.93
/** kg·m², flywheel included. */
export const ENGINE_INERTIA = 0.22
export const RPM_PER_RAD = 30 / Math.PI

/** The clutch and the shaft behind it, where the engine and the car pull on each other. Radians, seconds and Nm. */
export type Drivetrain = {
  /** Speed of the shaft on the car side of the clutch. */
  speed: number
  /** How that speed would change by itself, without the engine. */
  coast: number
  /** Change of that speed per Nm coming from the engine; 0 when the car cannot move. */
  compliance: number
  /** Most the clutch, or the tyres behind it, can carry. */
  capacity: number
  /** Demand in %, from the pedal or the cruise control, once the stability control has had its say. */
  throttle: number
  /** What goes through the clutch, positive when the engine pushes the car. */
  torque: number
}

export const createDrivetrain = (): Drivetrain => ({ speed: 0, coast: 0, compliance: 0, capacity: 0, throttle: 0, torque: 0 })

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

type Curve = readonly (readonly [x: number, y: number])[]

export function interpolate(curve: Curve, x: number) {
  let [fromX, fromY] = curve[0]!
  for (const [toX, toY] of curve) {
    if (x <= toX) return toX === fromX ? toY : fromY + ((x - fromX) / (toX - fromX)) * (toY - fromY)
    fromX = toX
    fromY = toY
  }
  return fromY
}

/** Full load: 300 Nm from 1750 to 2500 rpm, 105 kW at 4000 rpm, governed just under 5000 rpm. */
const FULL_LOAD: Curve = [
  [600, 90],
  [1000, 165],
  [1250, 225],
  [1500, 275],
  [1750, 300],
  [2500, 300],
  [3000, 287],
  [3500, 271],
  [4000, 251],
  [4500, 198],
  [4750, 150],
  [4950, 0],
  [5100, -60],
]
export const fullTorque = (rpm: number) => interpolate(FULL_LOAD, rpm)
export const frictionTorque = (rpm: number) => 20 + 0.009 * rpm

/** Closed throttle: fuel is cut on overrun and comes back gradually near idle. */
export const overrunTorque = (rpm: number) => -frictionTorque(rpm) * clamp((rpm - 900) / 300, 0, 1)

export const pedalTorque = (pedal: number, rpm: number) => {
  const closed = overrunTorque(rpm)
  return closed + (pedal / 100) * (fullTorque(rpm) - closed)
}

/** Pedal position that gives this torque: what a driver finds by feel. */
export const pedalFor = (torque: number, rpm: number) => {
  const closed = overrunTorque(rpm)
  return clamp(((torque - closed) / Math.max(1, fullTorque(rpm) - closed)) * 100, 0, 100)
}
