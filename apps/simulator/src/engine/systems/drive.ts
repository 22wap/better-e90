import { bool, num, oneOf } from '@e90/protocol'
import {
  DRIVELINE_EFFICIENCY,
  ENGINE_INERTIA,
  RPM_PER_RAD,
  WHEEL_RADIUS,
  clamp,
  forwardGears,
  fullTorque,
  gears,
  overrunTorque,
  pedalFor,
  ratios,
  type Gear,
} from '../drivetrain'
import { approach, defineSystem, ramp } from '../system'

const MASS = 1505
/** Spinning wheels, as extra kg to push. */
const WHEELS_MASS = 40
const GRAVITY = 9.81
const DRAG_AREA = 0.27 * 2.17
const WHEELBASE = 2.76
const TRACK = 1.52
const STEERING_RATIO = 16
/** m/s above which the car understeers more than it follows the wheel. */
const STEERING_SPEED = 26

const BAR_PER_PERCENT = 1.2
const NEWTON_PER_BAR = 150
const HANDBRAKE_FORCE = 5200
/** Seconds the hill start assistant keeps the brakes on after the pedal is released. */
const HILL_HOLD = 2

/** Nm, well above what the engine gives. */
const CLUTCH_CAPACITY = 420
const LAUNCH_CAPACITY = 300
/** Below this the driver has to press or slip the clutch. */
const LOWEST_RPM = 850
/** Slowing down, the driver declutches earlier: a cold engine idles fast and would push against the brakes. */
const DECLUTCH_RPM = 1050
/** Most demand let through in first gear, in %, to spare the driveline. */
const FIRST_GEAR_LIMIT = 90
const CRUISE_MIN_SPEED = 30
/** Rear brakes get less, as the car leans on its front wheels. */
const REAR_BRAKE_SHARE = 0.6
/** km/h under which speed and rpm are too low to tell the gear. */
const GEAR_MIN_SPEED = 4

/** What the left foot is doing. `launch` slips the clutch to pull away, `closing` ends a gear change. */
type Clutch = 'free' | 'pressed' | 'launch' | 'closing' | 'closed'

const shaftRpm = (velocity: number, gear: Gear) => (velocity / WHEEL_RADIUS) * ratios[gear] * RPM_PER_RAD
const leverageOf = (gear: Gear) => (ratios[gear] * DRIVELINE_EFFICIENCY) / WHEEL_RADIUS

/** Share of full throttle needed in this gear just to hold the speed; over 100 when the engine cannot. */
const holdingLoad = (velocity: number, gear: Gear, resistance: number) =>
  (resistance / (leverageOf(gear) * Math.max(1, fullTorque(shaftRpm(velocity, gear))))) * 100

const upshiftRpm = (throttle: number) => 1750 + Math.max(0, throttle - 30) * 36
const downshiftRpm = (load: number) => 1130 + Math.max(0, load - 40) * 16
/** Above `downshiftRpm` by more than a gear change loses uphill, so that the gears do not hunt. */
const comfortableRpm = (load: number) => 1250 + Math.max(0, load - 40) * 20

/** Highest gear that pulls well enough. `kick` is how hard the driver pushes for more than holding the speed. */
function gearFor(velocity: number, kick: number, resistance: number): Gear {
  for (let i = forwardGears.length - 1; i > 0; i--) {
    const gear = forwardGears[i]!
    if (shaftRpm(velocity, gear) >= comfortableRpm(Math.max(kick, holdingLoad(velocity, gear, resistance)))) return gear
  }
  return '1'
}

/** Gear change worth doing now, or the same gear. */
function nextGear(gear: Gear, velocity: number, throttle: number, kick: number, resistance: number): Gear {
  if (gear === 'N' || gear === 'R') return gear
  const rpm = shaftRpm(velocity, gear)
  const higher = forwardGears[forwardGears.indexOf(gear) + 1]
  if (higher && rpm > upshiftRpm(throttle)) {
    if (shaftRpm(velocity, higher) > comfortableRpm(holdingLoad(velocity, higher, resistance))) return higher
  }
  const load = Math.max(kick, holdingLoad(velocity, gear, resistance))
  if (gear !== '1' && rpm < downshiftRpm(load)) {
    const lower = gearFor(velocity, kick, resistance)
    if (ratios[lower] > ratios[gear] && shaftRpm(velocity, lower) < upshiftRpm(Math.max(throttle, load)) * 0.9) return lower
  }
  return gear
}

export const drive = defineSystem({
  name: 'drive',
  label: 'Conduite',
  inputs: {
    throttle: num('Accélérateur', { unit: '%', min: 0, max: 100 }),
    brake: num('Frein', { unit: '%', min: 0, max: 100 }),
    clutch: bool('Embrayage appuyé'),
    gear: oneOf('Levier de vitesses', ['N', 'R', '1', '2', '3', '4', '5', '6']),
    autoShift: bool('Vitesses automatiques', true),
    autopilot: bool('Conducteur automatique'),
    targetSpeed: num('Vitesse visée', { unit: 'km/h', min: 0, max: 220 }),
    steering: num('Volant (positif = gauche)', { unit: '°', min: -540, max: 540 }),
    handbrake: bool('Frein à main', true),
    slope: num('Pente', { unit: '%', min: -20, max: 20 }),
    cruise: bool('Régulateur de vitesse'),
    grip: num('Adhérence', { unit: '%', min: 5, max: 100, default: 100 }),
    stabilityButton: oneOf('Antidérapage', ['on', 'dtc', 'off']),
  },
  create({ drivetrain }) {
    /** m/s, positive forward. */
    let velocity = 0
    let acceleration = 0
    let steering = 0
    let yaw = 0
    let throttle = 0
    let steadyThrottle = 0
    /** Same, for the driver's own foot alone. */
    let kick = 0
    let pressure = 0
    let hillHold = 0

    let lever: Gear = 'N'
    let clutch: Clutch = 'free'
    let clutchTime = 0
    /** Clutch pedal released: 0 fully pressed, 1 fully up. */
    let engagement = 1
    let planned: Gear | null = null

    let wantedAcceleration = 0
    let trim = 0
    let braking = false

    let cruising = false
    let cruiseSpeed = 0
    let cruiseDemand = 0

    let torqueLimit = 1
    let intervening = 0
    let wheelspin = false
    let guess: Gear = 'N'
    let guessTime = 0

    const moveClutch = (next: Clutch) => {
      if (next === clutch) return
      clutch = next
      clutchTime = 0
    }
    const coupled = () => clutch === 'launch' || clutch === 'closing' || clutch === 'closed'

    /** The virtual right foot: pedals that bring the car to `target` like a calm driver. */
    const follow = (target: number, resistance: number, rpm: number, dt: number) => {
      const heading = lever === 'R' ? -1 : 1
      const travel = velocity * heading
      const error = target - travel
      const calm = target === 0 ? -clamp(0.45 * travel, 0.7, 2.2) : clamp(0.4 * error, -2, 2 / (1 + travel / 25))
      if (calm < 0 || coupled()) wantedAcceleration = ramp(wantedAcceleration, calm, 1.5, dt)
      else if (travel < 0.3) wantedAcceleration = 0
      if (target === 0) trim = 0
      else if (clutch === 'closed' && Math.abs(error) < 2 && Math.abs(acceleration) < 0.2) trim = clamp(trim + error * 120 * dt, -800, 800)

      // The last metre: enough pedal to stay put, more on a slope.
      if (target === 0 && travel < 0.2) return { throttle: 0, brake: 12 + Math.abs(resistance) / (BAR_PER_PERCENT * NEWTON_PER_BAR) }
      const ratio = Math.abs(ratios[lever])
      const mass = MASS + WHEELS_MASS + (ENGINE_INERTIA * ratio ** 2) / WHEEL_RADIUS ** 2
      const force = mass * wantedAcceleration + resistance * heading + trim
      const leverage = Math.abs(leverageOf(lever))
      const surplus = (coupled() ? overrunTorque(rpm) * leverage : 0) - force
      // Lifting off is enough for small corrections: no flickering brake lights.
      braking = surplus > (braking ? 0 : 300)
      return {
        throttle: coupled() && !braking ? pedalFor(force / leverage, rpm) : 0,
        brake: braking ? clamp(surplus / (BAR_PER_PERCENT * NEWTON_PER_BAR), 1, 60) : 0,
      }
    }

    /** The virtual left foot and right hand. */
    const shift = (
      { going, reverse, hardBraking }: { going: boolean; reverse: boolean; hardBraking: boolean },
      { engineRuns, awake, rpm }: { engineRuns: boolean; awake: boolean; rpm: number },
      resistance: number,
    ) => {
      const standing = Math.abs(velocity) < 0.3
      const slow = Math.abs(velocity) < 3
      const change = nextGear(lever, velocity, steadyThrottle, kick, resistance)
      switch (clutch) {
        case 'free':
          if (awake && (going || reverse || !slow)) moveClutch('pressed')
          break
        case 'pressed':
          if (clutchTime > 0.2) lever = standing || velocity < 0 ? (reverse ? 'R' : '1') : (planned ?? gearFor(velocity, kick, resistance))
          if (standing && !going && (!reverse || !awake) && clutchTime > 1) {
            lever = 'N'
            moveClutch('free')
          } else if (clutchTime > (steadyThrottle > 80 ? 0.22 : 0.4) && engineRuns && !hardBraking && (going || !slow)) {
            if (shaftRpm(velocity, lever) >= LOWEST_RPM) moveClutch('closing')
            else if (going && rpm > 600) moveClutch('launch')
          }
          break
        case 'launch':
          if (!going || !engineRuns) moveClutch('pressed')
          else if (Math.abs(rpm - shaftRpm(velocity, lever)) < 30 && shaftRpm(velocity, lever) > LOWEST_RPM) moveClutch('closed')
          break
        case 'closing':
          if (engagement === 1) moveClutch('closed')
          break
        case 'closed':
          if (shaftRpm(velocity, lever) < (going ? LOWEST_RPM - 50 : DECLUTCH_RPM)) {
            planned = null
            moveClutch(going && change === lever ? 'launch' : 'pressed')
          } else if (hardBraking || (change !== lever && (clutchTime > 1 || shaftRpm(velocity, lever) > 4200))) {
            planned = hardBraking ? null : change
            moveClutch('pressed')
          }
      }
    }

    return {
      step({ dt, time, get, set, inputs, setInput }) {
        const rpm = get('engine.rpm')
        const engineRuns = get('engine.state') === 'running'
        const awake = engineRuns || get('engine.stopStartActive')
        const weight = MASS * GRAVITY
        const grip = (inputs.grip / 100) * (1 - get('environment.rain') / 400)
        const airDensity = (get('environment.pressure') * 100) / (287 * (273 + get('environment.outsideTemperature')))

        const incline = Math.atan(inputs.slope / 100)
        const climb = weight * Math.sin(incline)
        const sign = Math.sign(velocity)
        const drag = 0.5 * airDensity * DRAG_AREA * velocity ** 2
        const rolling = weight * (0.01 + velocity ** 2 * 2.5e-6)

        const reverse = inputs.gear === 'R'
        const turningBack = inputs.autoShift && lever !== 'N' && (lever === 'R') !== reverse
        // Without an engine the only sensible thing left is to stop.
        const target = awake && !turningBack ? inputs.targetSpeed / 3.6 : 0
        let wish = inputs.throttle
        let brake = inputs.brake
        let going = wish > 0
        if (!inputs.cruise) cruising = false
        else if (!cruising && engineRuns && velocity * 3.6 > CRUISE_MIN_SPEED) {
          cruising = true
          cruiseSpeed = velocity
        }
        const overruled = inputs.autopilot && target < cruiseSpeed - 1
        const cancelled = overruled || brake > 0 || inputs.clutch || intervening > 0
        if (cancelled || !engineRuns || velocity * 3.6 < CRUISE_MIN_SPEED) cruising = false
        if (inputs.cruise !== cruising) setInput('cruise', cruising)

        const resisting = sign * (drag + rolling) + climb
        const cruiseThrottle = cruising ? follow(cruiseSpeed, resisting, rpm, dt).throttle : 0
        if (cruising) going = true
        else if (inputs.autopilot && get('power.terminal') !== 'off') {
          const pedals = follow(target, resisting, rpm, dt)
          wish = brake > 0 ? 0 : Math.max(wish, pedals.throttle)
          if (inputs.throttle === 0) brake = Math.max(brake, pedals.brake)
          going ||= target > 0 && Math.abs(velocity) < target + 0.3
        } else {
          wantedAcceleration = clamp(acceleration, -2, 2)
          trim = 0
        }
        going &&= inputs.brake < 5 && awake

        clutchTime += dt
        kick = approach(kick, inputs.throttle, 0.3, dt)
        if (coupled()) steadyThrottle = approach(steadyThrottle, Math.max(wish, cruiseThrottle), 0.3, dt)
        if (inputs.autoShift) {
          shift({ going, reverse, hardBraking: brake > 50 }, { engineRuns, awake, rpm }, resisting)
          const closingTime = steadyThrottle > 80 ? 0.25 : 0.5
          engagement = clutch === 'pressed' ? 0 : clutch === 'closing' ? Math.min(1, engagement + dt / closingTime) : 1
          if (!reverse && inputs.gear !== lever) setInput('gear', lever)
        } else {
          // The gearbox only lets a gear in with the clutch down, and never against the way the car rolls.
          const accepts = inputs.clutch && (inputs.gear === 'R' ? velocity < 1.5 : velocity > -1.5)
          if (inputs.gear === 'N' || accepts) lever = inputs.gear
          engagement = inputs.clutch ? 0 : Math.min(1, engagement + dt / 2.2)
          moveClutch(inputs.clutch ? 'pressed' : lever === 'N' ? 'free' : engagement < 1 ? 'closing' : 'closed')
        }
        const lifted = inputs.autoShift && awake && (!coupled() || engagement < 0.2)
        throttle = ramp(throttle, lifted ? 0 : wish, 500, dt)
        cruiseDemand = ramp(cruiseDemand, lifted ? 0 : cruiseThrottle, 500, dt)

        const ratio = ratios[lever]
        const leverage = leverageOf(lever)
        const engineForce = drivetrain.torque * leverage
        const pullsAway = clutch === 'launch' && Math.abs(engineForce) > climb * Math.sign(leverage) * 1.3
        if (inputs.autopilot && inputs.autoShift && inputs.handbrake && pullsAway) setInput('handbrake', false)

        if (velocity === 0 && brake > 5) hillHold = HILL_HOLD
        else hillHold = velocity === 0 && Math.abs(climb) > rolling && engineForce * Math.sign(climb) < Math.abs(climb) ? hillHold - dt : 0
        const pressureTarget = brake * BAR_PER_PERCENT
        pressure = hillHold > 0 ? Math.max(pressure, pressureTarget) : approach(pressure, pressureTarget, 0.08, dt)

        steering = ramp(steering, inputs.steering, 600, dt)
        const wheelAngle = (steering * Math.PI) / 180 / STEERING_RATIO
        const wantedCurvature = Math.tan(wheelAngle) / (WHEELBASE * (1 + (velocity / STEERING_SPEED) ** 2))
        const wantedLateral = velocity ** 2 * wantedCurvature
        const lateralLimit = grip * GRAVITY * 0.95
        const sliding = Math.abs(wantedLateral) > lateralLimit
        const lateral = clamp(wantedLateral, -lateralLimit, lateralLimit)
        yaw = approach(yaw, sliding ? lateral / velocity : velocity * wantedCurvature, 0.12, dt)

        // Tyres share their grip between turning and pushing or braking.
        const gripLeft = grip * 1.05 * Math.sqrt(Math.max(0.05, 1 - (lateral / (grip * GRAVITY)) ** 2))
        const rearGrip = gripLeft * weight * clamp(0.5 + (0.19 * acceleration) / GRAVITY, 0.3, 0.7)
        const handbrake = inputs.handbrake ? HANDBRAKE_FORCE : 0
        const rearLocked = handbrake > rearGrip
        const pedalBrake = pressure * NEWTON_PER_BAR
        const antilock = velocity !== 0 && pedalBrake > gripLeft * weight
        const cornering = Math.abs(lateral * wheelAngle) * MASS * 0.5 + (sliding ? grip * weight * 0.15 : 0)
        const resistance = rolling + cornering + Math.min(gripLeft * weight, pedalBrake + Math.min(handbrake, rearGrip))

        const mass = MASS + WHEELS_MASS
        const pushed = velocity + ((engineForce - sign * drag - climb) / mass) * dt
        const slowed = (resistance / mass) * dt
        const before = velocity
        velocity = Math.abs(pushed) <= slowed ? 0 : pushed - Math.sign(pushed) * slowed
        acceleration = approach(acceleration, (velocity - before) / dt, 0.1, dt)

        // Tyres that let go behave like a second clutch: they carry a limited force and the wheels follow the engine.
        const clutchCapacity =
          lever === 'N' || clutch === 'pressed' || clutch === 'free'
            ? 0
            : clutch === 'launch'
              ? LAUNCH_CAPACITY * clamp((rpm - 700) / (1000 + wish * 6), 0, 1)
              : CLUTCH_CAPACITY * engagement ** 3
        const tyreCapacity = ratio === 0 ? 0 : rearGrip / Math.abs(leverage)
        // Sliding rubber grips less, so the wheels keep spinning until the engine asks for clearly less.
        wheelspin = clutchCapacity > tyreCapacity && Math.abs(drivetrain.torque) > tyreCapacity * (wheelspin ? 0.85 : 0.97)
        const rearVelocity = rearLocked && velocity !== 0 ? 0 : wheelspin ? ((rpm / RPM_PER_RAD) * WHEEL_RADIUS) / ratio : velocity
        const slip = Math.abs(rearVelocity - velocity)

        const held = velocity === 0 && Math.abs(climb) <= resistance
        const against = velocity === 0 ? Math.sign(climb) * resistance : -Math.sign(velocity) * (drag + resistance)
        drivetrain.speed = (velocity / WHEEL_RADIUS) * ratio
        drivetrain.coast = held ? 0 : ((against - climb) / mass / WHEEL_RADIUS) * ratio
        drivetrain.compliance = held ? 0 : ((leverage / mass) * ratio) / WHEEL_RADIUS
        drivetrain.capacity = Math.min(clutchCapacity, wheelspin ? tyreCapacity * 0.9 : tyreCapacity)

        const tolerated = inputs.stabilityButton === 'dtc' ? 3.5 : 1.2
        const unstable = inputs.stabilityButton !== 'off' && ((wheelspin && slip > tolerated) || (sliding && Math.abs(velocity) > 5))
        intervening = unstable ? 0.6 : Math.max(0, intervening - dt)
        torqueLimit = unstable ? ramp(torqueLimit, 0.05, 4, dt) : ramp(torqueLimit, 1, 0.8, dt)
        const demandLimit = lever === '1' || lever === 'R' ? FIRST_GEAR_LIMIT : 100
        drivetrain.throttle = Math.min(demandLimit, Math.max(throttle, cruiseDemand)) * torqueLimit

        // Read before this step writes them, so that speed and rpm are of the same moment.
        const shownSpeed = get('drive.speed')
        let match: Gear = 'N'
        if (get('drive.reverse')) match = 'R'
        else if (shownSpeed > GEAR_MIN_SPEED && !get('drive.clutchPressed') && !get('drive.neutral'))
          match = gears.find(gear => ratios[gear] > 0 && Math.abs(rpm / shaftRpm(shownSpeed / 3.6, gear) - 1) < 0.05) ?? 'N'
        guessTime = match === guess ? guessTime + dt : 0
        guess = match
        // A gear only counts once the ratio has settled: rpm sweeps past other ratios during a change.
        set('drive.gear', match === 'R' || guessTime > 0.3 ? match : 'N')

        const kmh = (value: number) => Math.abs(value) * 3.6
        const release = antilock ? 0.93 + 0.05 * Math.sin(time * 50) : 1
        const half = (yaw * TRACK) / 2
        const steer = Math.cos(wheelAngle)
        const wheelPressure = antilock ? ((gripLeft * weight) / NEWTON_PER_BAR) * release : pressure
        set('drive.brakePressureFrontLeft', wheelPressure)
        set('drive.brakePressureFrontRight', wheelPressure)
        set('drive.brakePressureRearLeft', wheelPressure * REAR_BRAKE_SHARE)
        set('drive.brakePressureRearRight', wheelPressure * REAR_BRAKE_SHARE)
        set('drive.cruiseActive', cruising)
        set('drive.cruiseTarget', cruiseSpeed * 3.6)
        set('drive.speed', kmh(velocity))
        set('drive.displayedSpeed', kmh(velocity) + Math.min(kmh(velocity), 1 + kmh(velocity) * 0.03))
        set('drive.direction', velocity === 0 ? 'stopped' : velocity > 0 ? 'forward' : 'backward')
        set('drive.wheelFrontLeft', kmh(((velocity - half) / steer) * release))
        set('drive.wheelFrontRight', kmh(((velocity + half) / steer) * release))
        set('drive.wheelRearLeft', rearLocked ? 0 : kmh((rearVelocity - half) * release))
        set('drive.wheelRearRight', rearLocked ? 0 : kmh((rearVelocity + half) * release))
        set('drive.accelerationLong', acceleration)
        set('drive.accelerationLat', velocity * yaw)
        set('drive.yawRate', (yaw * 180) / Math.PI)
        set('drive.steeringAngle', steering)
        set('drive.acceleratorPedal', throttle)
        set('drive.brakePressed', brake > 0)
        set('drive.brakePressure', pressure)
        set('drive.clutchPressed', clutch === 'pressed')
        set('drive.neutral', lever === 'N')
        set('drive.reverse', lever === 'R')
        set('drive.handbrake', inputs.handbrake)
        set('drive.stability', inputs.stabilityButton === 'off' ? 'off' : intervening > 0 ? 'intervening' : inputs.stabilityButton)
      },
    }
  },
})
