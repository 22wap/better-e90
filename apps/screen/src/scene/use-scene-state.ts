import { computed } from 'vue'
import { useSignal } from '../car/car'
import { useStage } from '../stage/stage'
import type { SceneState } from './state'

const radians = (degrees: number) => (degrees * Math.PI) / 180

export function useSceneState() {
  const s = {
    awake: useSignal('power.awake'),
    speed: useSignal('drive.speed'),
    direction: useSignal('drive.direction'),
    long: useSignal('drive.accelerationLong'),
    lat: useSignal('drive.accelerationLat'),
    steering: useSignal('drive.steeringAngle'),
    frontLeft: useSignal('body.doorFrontLeft'),
    frontRight: useSignal('body.doorFrontRight'),
    rearLeft: useSignal('body.doorRearLeft'),
    rearRight: useSignal('body.doorRearRight'),
    boot: useSignal('body.boot'),
    bonnet: useSignal('body.bonnet'),
    windowFrontLeft: useSignal('body.windowFrontLeft'),
    windowFrontRight: useSignal('body.windowFrontRight'),
    windowRearLeft: useSignal('body.windowRearLeft'),
    windowRearRight: useSignal('body.windowRearRight'),
    mirrorsFolded: useSignal('body.mirrorsFolded'),
    parking: useSignal('lights.parking'),
    lowBeam: useSignal('lights.lowBeam'),
    highBeam: useSignal('lights.highBeam'),
    fogFront: useSignal('lights.fogFront'),
    fogRear: useSignal('lights.fogRear'),
    brake: useSignal('lights.brake'),
    reverse: useSignal('lights.reverse'),
    indicator: useSignal('lights.indicator'),
    indicatorLit: useSignal('lights.indicatorLit'),
    interior: useSignal('lights.interior'),
    wiping: useSignal('environment.wiping'),
    rain: useSignal('environment.rain'),
    brightness: useSignal('environment.brightness'),
    outsideTemperature: useSignal('environment.outsideTemperature'),
    iceRisk: useSignal('environment.iceRisk'),
  }

  const { movement } = useStage()

  return computed<SceneState>(() => {
    const lit = (side: 'left' | 'right') => s.indicatorLit.value === true && (s.indicator.value === side || s.indicator.value === 'hazard')
    const open = (value: boolean | null) => (value ? 1 : 0)
    const share = (percent: number | null, unknown = 0) => (percent ?? unknown) / 100
    return {
      speed: ((s.speed.value ?? 0) / 3.6) * (s.direction.value === 'backward' ? -1 : 1),
      acceleration: { long: s.long.value ?? 0, lat: s.lat.value ?? 0 },
      steering: radians(s.steering.value ?? 0),
      openings: {
        frontLeft: open(s.frontLeft.value),
        frontRight: open(s.frontRight.value),
        rearLeft: open(s.rearLeft.value),
        rearRight: open(s.rearRight.value),
        boot: open(s.boot.value),
        bonnet: open(s.bonnet.value),
      },
      windows: {
        frontLeft: share(s.windowFrontLeft.value),
        frontRight: share(s.windowFrontRight.value),
        rearLeft: share(s.windowRearLeft.value),
        rearRight: share(s.windowRearRight.value),
      },
      mirrorsFolded: s.mirrorsFolded.value === true,
      parked: movement.value === 'parked',
      lamps: {
        parking: s.parking.value === true,
        lowBeam: s.lowBeam.value === true,
        highBeam: s.highBeam.value === true,
        fogFront: s.fogFront.value === true,
        fogRear: s.fogRear.value === true,
        brake: s.brake.value === true,
        reverse: s.reverse.value === true,
        indicatorLeft: lit('left'),
        indicatorRight: lit('right'),
      },
      interiorLight: share(s.interior.value),
      wiping: s.wiping.value === true,
      rain: share(s.rain.value),
      daylight: share(s.brightness.value, 80),
      outsideTemperature: s.outsideTemperature.value,
      iceRisk: s.iceRisk.value === true,
      awake: s.awake.value === true,
    }
  })
}
