import { computed, type Ref } from 'vue'
import {
  useDaylight,
  useDoors,
  useIndicators,
  useInteriorLight,
  useLamps,
  useMirrors,
  useMotion,
  useOutsideTemperature,
  useRain,
  useSpeed,
  useSteering,
  useWindows,
  useWipers,
} from '../car'
import { useStage } from '../stage/stage'
import type { SceneState } from './state'

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Sensors never stand still. A change under one `step` cannot be seen: it must not wake the scene up. Unknown means 0. */
const steady = (sensor: Readonly<Ref<number | null>>, step: number) => computed(() => Math.round((sensor.value ?? 0) / step) * step + 0)
/** m/s² */
const ACCELERATION_STEP = 0.1
/** Degrees at the steering wheel. */
const STEERING_STEP = 1

export function useSceneState() {
  const { speed, direction } = useSpeed()
  const { accelerationLong, accelerationLat } = useMotion()
  const { angle } = useSteering()
  const doors = useDoors()
  const windows = useWindows()
  const { folded } = useMirrors()
  const lamps = useLamps()
  const { side, lit } = useIndicators()
  const { level: interior } = useInteriorLight()
  const { wiping } = useWipers()
  const { intensity: rain } = useRain()
  const { brightness } = useDaylight()
  const { temperature, iceRisk } = useOutsideTemperature()
  const { movement } = useStage()

  const long = steady(accelerationLong, ACCELERATION_STEP)
  const lat = steady(accelerationLat, ACCELERATION_STEP)
  const steering = steady(angle, STEERING_STEP)
  const blinking = (which: 'left' | 'right') => computed(() => lit.value === true && (side.value === which || side.value === 'hazard'))
  const indicatorLeft = blinking('left')
  const indicatorRight = blinking('right')
  const open = (value: boolean | null) => (value ? 1 : 0)
  const share = (percent: number | null, unknown = 0) => (percent ?? unknown) / 100

  return computed<SceneState>(() => ({
    speed: ((speed.value ?? 0) / 3.6) * (direction.value === 'backward' ? -1 : 1),
    acceleration: { long: long.value, lat: lat.value },
    steering: radians(steering.value),
    openings: {
      frontLeft: open(doors.frontLeft.value),
      frontRight: open(doors.frontRight.value),
      rearLeft: open(doors.rearLeft.value),
      rearRight: open(doors.rearRight.value),
      boot: open(doors.boot.value),
      bonnet: open(doors.bonnet.value),
    },
    windows: {
      frontLeft: share(windows.frontLeft.value),
      frontRight: share(windows.frontRight.value),
      rearLeft: share(windows.rearLeft.value),
      rearRight: share(windows.rearRight.value),
    },
    mirrorsFolded: folded.value === true,
    parked: movement.value === 'parked',
    lamps: {
      parking: lamps.parking.value === true,
      lowBeam: lamps.lowBeam.value === true,
      highBeam: lamps.highBeam.value === true,
      fogFront: lamps.fogFront.value === true,
      fogRear: lamps.fogRear.value === true,
      brake: lamps.brake.value === true,
      reverse: lamps.reverse.value === true,
      indicatorLeft: indicatorLeft.value,
      indicatorRight: indicatorRight.value,
    },
    interiorLight: share(interior.value),
    wiping: wiping.value === true,
    rain: share(rain.value),
    daylight: share(brightness.value, 80),
    outsideTemperature: temperature.value,
    iceRisk: iceRisk.value === true,
  }))
}
