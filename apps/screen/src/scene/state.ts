/** Everything the 3D view reacts to, already in units a scene understands. Unknown values are replaced by a calm default. */
export type SceneState = {
  /** m/s, negative in reverse. */
  speed: number
  /** m/s², forward and to the left. */
  acceleration: { long: number; lat: number }
  /** Steering-wheel angle in radians, positive to the left. */
  steering: number
  /** 0 closed, 1 open. */
  openings: Record<Opening, number>
  /** 0 closed, 1 fully down. */
  windows: Record<Corner, number>
  mirrorsFolded: boolean
  /** The drive is over, or has not begun: not just stopped in traffic. */
  parked: boolean
  lamps: Record<Lamp, boolean>
  /** 0..1 */
  interiorLight: number
  wiping: boolean
  /** 0..1 */
  rain: number
  /** 0 black night, 1 full daylight. */
  daylight: number
  /** °C, null when unknown. */
  outsideTemperature: number | null
  iceRisk: boolean
  /** False when the car sleeps or the link is lost: the scene settles and dims. */
  awake: boolean
}

export type Corner = 'frontLeft' | 'frontRight' | 'rearLeft' | 'rearRight'
export type Opening = Corner | 'boot' | 'bonnet'
export type Lamp = 'parking' | 'lowBeam' | 'highBeam' | 'fogFront' | 'fogRear' | 'brake' | 'reverse' | 'indicatorLeft' | 'indicatorRight'

export const corners = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'] as const satisfies readonly Corner[]

/** A part of the scene: the car, the road and weather. Units are metres, y up, the car looks towards +z and stands on y = 0. */
export type SceneLayer = {
  object: import('three').Object3D
  /** Moves towards `state` and returns true while something is still moving, so that a still scene costs nothing. */
  update(state: Readonly<SceneState>, dt: number): boolean
  dispose(): void
}
