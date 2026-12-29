import { bool, num } from '@e90/protocol'
import { ENGINE_INERTIA, RPM_PER_RAD, clamp, frictionTorque, fullTorque, interpolate, pedalTorque } from '../drivetrain'
import { approach, defineSystem, ramp, type Context } from '../system'

type State = 'stopped' | 'starting' | 'running'

const IDLE_RPM = 780
const STALL_RPM = 400
/** Above this, wheels dragging the engine are enough to fire it. */
const PUSH_START_RPM = 500
const CRANK_RPM = 240
/** Compression holding a stopped engine, in Nm. */
const BREAKAWAY = 60
/** Below this the starter only clicks. */
const CRANK_VOLTAGE = 9.6
const STOP_DELAY = 0.8
/** Longer when the car has not moved yet: the driver has just started it to leave. */
const FIRST_STOP_DELAY = 10
const AFTERGLOW_SECONDS = 120

/** Turbo pressure above ambient at full load, in hPa. */
const FULL_BOOST = [
  [800, 80],
  [1250, 700],
  [1750, 1280],
  [2500, 1320],
  [4000, 1250],
  [4900, 1000],
] as const
const SEA_LEVEL = 1013
/** « Défaut moteur, puissance réduite », and what is left of the torque then. */
const REDUCED_POWER = 29
const REDUCED_SHARE = 0.5

/** J/K. The coolant figure includes the metal that warms up with it. */
const COOLANT_CAPACITY = 75_000
/** The little that still heats up together once the pump draws air. */
const DRY_COOLANT_CAPACITY = 35_000
/** Share of the circuit that a top-up fills with cold liquid. */
const TOP_UP_SHARE = 0.15
const TOP_UP_SECONDS = 10
const OIL_CAPACITY = 24_000
const FULL_OIL_LEVEL = 52

const SOOT_LIMIT = 24
const SOOT_CLEAN = 3
/** Slow driving a running regeneration puts up with, in seconds. */
const REGENERATION_PATIENCE = 120

export const engine = defineSystem({
  name: 'engine',
  label: 'Moteur',
  inputs: {
    stopStartButton: bool('Stop-start autorisé', true),
    warm: bool('Moteur déjà chaud'),
    requestRegeneration: bool('Demander une régénération'),
    boostLeak: num('Fuite de turbo', { unit: '%', min: 0, max: 100 }),
    thermostatStuckOpen: bool('Thermostat bloqué ouvert'),
    oilLoss: num('Huile perdue', { unit: '%', min: 0, max: 100 }),
  },
  create({ drivetrain }) {
    let state: State = 'stopped'
    let hasRun = false
    let warm = false
    /** Coolant gone from the circuit: 0 full, 1 too low for the pump. */
    let missingCoolant = 0
    let speed = 0
    let crankTime = 0
    let idleTrim = 0
    let autoStopped = false
    let restarting = false
    let drivenSinceStart = false
    let standing = 0
    let slowRegeneration = 0
    let glowTime = 0
    let runningTime = 0

    /** Shares torque with the car through the clutch and returns the new engine speed. */
    const turn = (torque: number, dt: number) => {
      const { speed: shaft, coast, compliance, capacity } = drivetrain
      // Solving for the end of the step keeps a closed clutch rigid at this step length.
      const transfer = (torque / ENGINE_INERTIA + (speed - shaft) / dt - coast) / (1 / ENGINE_INERTIA + compliance)
      drivetrain.torque = clamp(transfer, -capacity, capacity)
      const next = speed + (dt * (torque - drivetrain.torque)) / ENGINE_INERTIA
      const holding = compliance > 0 ? clamp((-shaft / dt - coast) / compliance, -capacity, capacity) : 0
      if (next > 0 && !(speed === 0 && torque <= 0 && holding > -BREAKAWAY)) return next
      drivetrain.torque = holding
      return 0
    }

    /** Why the stop-start leaves the engine running, '' when nothing prevents it. */
    const stopBlocker = (get: Context['get'], enabled: boolean) => {
      // Limits are looser once the engine is off, or it would start again at once.
      const margin = autoStopped ? 1 : 0
      const outside = get('environment.outsideTemperature')
      const cabinGap = Math.abs(get('climate.cabinTemperature') - get('climate.setpointLeft'))
      if (!enabled) return 'bouton désactivé'
      if (get('body.bonnet')) return 'capot ouvert'
      if (get('engine.coolantTemperature') < 50 - margin * 10) return 'moteur froid'
      if (get('engine.coolantTemperature') > 105) return 'moteur trop chaud'
      if (outside < 3 - margin || outside > 30 + margin) return 'température extérieure'
      if (get('engine.dpfRegeneration') === 'active') return 'régénération du filtre'
      if (get('climate.defrostFront')) return 'dégivrage'
      if (get('climate.on') && cabinGap > 6 + margin * 2) return 'habitacle'
      if (get('power.batteryVoltage') < 12) return 'batterie'
      return drivenSinceStart || autoStopped || warm ? '' : 'pas encore roulé'
    }

    return {
      step({ dt, get, set, inputs, setInput }) {
        const terminal = get('power.terminal')
        const powered = terminal === 'on' || terminal === 'cranking'
        const fuelled = powered && get('trip.fuelLevel') > 0
        const outside = get('environment.outsideTemperature')
        if (inputs.warm && !warm) {
          hasRun = true
          set('engine.coolantTemperature', 88)
          set('engine.oilTemperature', 90)
          set('engine.fuelTemperature', outside + 25)
          set('engine.catalystTemperature', 240)
          set('engine.exhaustTemperature', 220)
        }
        warm = inputs.warm
        const ambient = get('environment.pressure')
        const carSpeed = get('drive.speed')
        const clutchPressed = get('drive.clutchPressed')
        const coolant = get('engine.coolantTemperature')
        const oil = get('engine.oilTemperature')
        let regeneration = get('engine.dpfRegeneration')
        let rpm = speed * RPM_PER_RAD

        const blocker = powered ? stopBlocker(get, inputs.stopStartButton) : ''
        const needed = clutchPressed || carSpeed > 3 || blocker !== ''
        if (state === 'running') {
          if (carSpeed > 5) drivenSinceStart = true
          standing = carSpeed === 0 && get('drive.neutral') && !clutchPressed ? standing + dt : 0
          const wanted = terminal === 'on' && !blocker && standing > (drivenSinceStart ? STOP_DELAY : FIRST_STOP_DELAY)
          if (wanted) autoStopped = true
          if (wanted || !fuelled || rpm < STALL_RPM) state = 'stopped'
        } else if (!powered) {
          state = 'stopped'
          autoStopped = false
        } else if (terminal === 'cranking' || (autoStopped && needed)) {
          if (state === 'stopped') crankTime = 0
          state = 'starting'
          restarting = autoStopped
          autoStopped = false
        } else if (state === 'starting' && (!restarting || crankTime > 5)) state = 'stopped'
        else if (state === 'stopped' && !autoStopped && fuelled && rpm > PUSH_START_RPM) state = 'running'

        let starter = 0
        let firing = state === 'running'
        if (state === 'starting') {
          crankTime += dt
          if (get('power.batteryVoltage') > CRANK_VOLTAGE) starter = clamp((CRANK_RPM - rpm) * 2, 0, 160)
          firing = fuelled && rpm > CRANK_RPM * 0.7 && crankTime > (restarting ? 0.25 : 0.55 + Math.max(0, 5 - coolant) * 0.03)
          if (rpm > 650) state = 'running'
        }
        if (state === 'running') hasRun = true
        else {
          drivenSinceStart = false
          standing = 0
        }

        const friction = frictionTorque(rpm)
        const full = fullTorque(rpm) * (get('alerts.checkControl').includes(REDUCED_POWER) ? REDUCED_SHARE : 1)
        const fullBoost = interpolate(FULL_BOOST, rpm)
        const boost = get('engine.boostPressure')
        const smokeLimit = full * Math.min(1, (1.08 * boost) / (SEA_LEVEL + fullBoost))
        const demand = state === 'running' ? pedalTorque(drivetrain.throttle, rpm) : -friction

        const idle = IDLE_RPM + clamp((60 - coolant) * 3.2, 0, 250) + (regeneration === 'active' ? 80 : 0)
        const idleError = idle - rpm
        idleTrim = !firing ? 0 : Math.abs(idleError) < 150 ? clamp(idleTrim + idleError * 0.4 * dt, 0, 60) : idleTrim
        const governed = Math.max(demand, idleTrim + idleError * 0.6)
        const torque = firing ? clamp(governed, -friction, Math.max(smokeLimit, -friction)) : speed > 0 ? -friction : 0

        const accessories = speed > 0 ? 5 + (get('climate.compressor') ? 10 : 0) + Math.max(0, 70 - oil) * 0.15 : 0
        speed = turn(torque - accessories + starter, dt)
        rpm = speed * RPM_PER_RAD

        const burnt = firing ? torque + friction : 0
        const load = firing ? clamp(burnt / (Math.max(full, 0) + friction), 0, 1) : 0
        const asked = firing ? clamp((demand + friction) / (Math.max(full, 0) + friction), load, 1) : 0
        set('engine.state', state)
        set('engine.stopStartActive', autoStopped)
        set('engine.stopStartEnabled', inputs.stopStartButton)
        set('engine.stopStartBlocker', blocker)

        const preheating = powered && !autoStopped && state !== 'running'
        glowTime = preheating ? glowTime + dt : 0
        runningTime = state === 'running' ? runningTime + dt : 0
        const afterglow = state === 'running' && coolant < 30 && runningTime < AFTERGLOW_SECONDS
        set('engine.glowLamp', preheating && glowTime < clamp((12 - coolant) * 0.2, 0, 6))
        set('engine.glowPower', preheating && coolant < 40 && glowTime < 20 ? 1200 : afterglow ? 350 : 0)
        set('engine.rpm', rpm)
        set('engine.torque', torque)
        set('engine.power', (torque * speed) / 1000)
        set('engine.load', load * 100)

        const boostTarget = ambient + fullBoost * asked ** 0.8
        const held = 1 - inputs.boostLeak / 100
        set('engine.boostTarget', boostTarget)
        const reachable = ambient + (boostTarget - ambient) * held
        // The turbo keeps spinning for a moment when the pedal is lifted, between two gears for instance.
        const lag = reachable < boost ? 0.9 : 0.2 + 500 / Math.max(rpm, 700)
        set('engine.boostPressure', approach(boost, reachable, lag, dt))
        const vanes = speed === 0 ? 0 : 85 - rpm * 0.013 + (boostTarget - boost) * 0.03
        set('engine.turboActuator', vanes)

        const railTarget = state === 'stopped' ? 0 : 250 + 1350 * clamp(0.7 * asked + (0.4 * (rpm - IDLE_RPM)) / 3200, 0, 1)
        set('engine.railTarget', railTarget)
        set('engine.railPressure', approach(get('engine.railPressure'), railTarget, state === 'stopped' ? 4 : 0.15, dt))

        const charge = get('engine.chargeAirTemperature')
        const egr = load > 0 && regeneration !== 'active' ? 70 * clamp(1 - load * 1.4, 0, 1) * clamp(1 - rpm / 4500, 0, 1) : 0
        set('engine.egrPosition', approach(get('engine.egrPosition'), egr, 0.2, dt))
        const density = (boost * 100) / (287 * (charge + 273))
        const airMass = density * 0.001995 * 0.87 * (rpm / 2) * 60 * (1 - egr / 200)
        set('engine.airMass', airMass)

        if (!hasRun) {
          // A car that has not run yet has the temperature of the place where it slept.
          set('engine.coolantTemperature', outside)
          set('engine.oilTemperature', outside)
          set('engine.fuelTemperature', outside)
          set('engine.chargeAirTemperature', outside)
          set('engine.exhaustTemperature', outside)
          set('engine.catalystTemperature', outside)
        } else {
          const metres = carSpeed / 3.6
          const fuelHeat = (burnt * speed) / 0.42
          const heater = get('climate.on') && get('climate.cabinTemperature') < get('climate.setpointLeft') + 1 ? get('climate.fan') * 6 : 0
          const thermostat = clamp((coolant - 87) / 8, inputs.thermostatStuckOpen ? 0.5 : 0, 1)
          const fan = !powered ? 0 : clamp(Math.max((coolant - 94) * 10, get('climate.compressor') && carSpeed < 50 ? 30 : 0), 0, 100)
          set('engine.coolingFan', approach(get('engine.coolingFan'), fan, 1.5, dt))
          const missing = ramp(missingCoolant, get('alerts.coolantLow') ? 1 : 0, 1 / TOP_UP_SECONDS, dt)
          const poured = Math.max(0, missingCoolant - missing)
          missingCoolant = missing
          const pumped = firing ? 1 - missing : 0
          const toOil = (coolant - oil) * (15 + pumped * 135)
          const coolantHeat =
            fuelHeat * Math.max(0.16, 0.43 - load * 0.36) -
            toOil -
            (coolant - outside) * (12 + metres * 0.4 + thermostat * pumped * (150 + fan * 5 + metres * 40)) -
            (coolant - get('climate.cabinTemperature')) * pumped * heater
          const capacity = COOLANT_CAPACITY + (DRY_COOLANT_CAPACITY - COOLANT_CAPACITY) * missing
          const chilled = (coolant - outside) * poured * TOP_UP_SHARE
          set('engine.coolantTemperature', coolant + (coolantHeat * dt) / capacity - chilled)
          const oilHeat = fuelHeat * 0.04 + toOil - (oil - outside) * (3 + metres * 0.3)
          set('engine.oilTemperature', oil + (oilHeat * dt) / OIL_CAPACITY)

          const underBonnet = clamp((coolant - outside) * 0.35, 0, 30)
          set('engine.fuelTemperature', approach(get('engine.fuelTemperature'), outside + underBonnet, 700, dt))
          const compression = Math.max(0, boost - ambient) * (0.03 - Math.min(metres, 35) * 0.0004)
          const heatSoak = underBonnet * (1 - Math.min(metres, 15) / 15) * 0.6
          set('engine.chargeAirTemperature', approach(charge, outside + 4 + compression + heatSoak, 20, dt))

          const gas = outside + 95 + rpm * 0.02 + 430 * load ** 0.9 * (0.5 + 0.5 * Math.min(1, rpm / 2500))
          const regenerating = firing && regeneration === 'active'
          const beforeCatalyst = !firing ? outside : regenerating ? Math.max(gas, 420) : gas
          const beforeFilter = !firing ? outside : regenerating ? Math.max(gas, 615) : gas - 25
          set('engine.catalystTemperature', approach(get('engine.catalystTemperature'), beforeCatalyst, firing ? 8 : 700, dt))
          set('engine.exhaustTemperature', approach(get('engine.exhaustTemperature'), beforeFilter, firing ? 25 : 900, dt))
        }
        set('engine.oilLevel', approach(get('engine.oilLevel'), FULL_OIL_LEVEL * (1 - inputs.oilLoss / 100), 10, dt))

        let soot = get('engine.dpfSoot')
        const travelled = (carSpeed / 3600) * dt
        const distance = get('engine.dpfDistance') + travelled
        set('engine.dpfRemaining', get('engine.dpfRemaining') - travelled)
        if (firing) soot += ((1 + burnt * speed * 0.00012) / 3600) * dt
        if (inputs.requestRegeneration) {
          setInput('requestRegeneration', false)
          if (regeneration === 'idle') regeneration = 'requested'
        }
        if (regeneration === 'idle' && soot >= SOOT_LIMIT) regeneration = 'requested'
        const favourable = state === 'running' && coolant >= 70 && carSpeed > 45
        if (regeneration === 'active') {
          slowRegeneration = favourable ? 0 : slowRegeneration + dt
          soot -= clamp((get('engine.exhaustTemperature') - 450) / 150, 0, 1) * 0.026 * dt
          if (state !== 'running' || slowRegeneration > REGENERATION_PATIENCE) regeneration = 'interrupted'
        } else if (regeneration !== 'idle' && favourable) {
          regeneration = 'active'
          slowRegeneration = 0
        }
        if (regeneration === 'active' && soot <= SOOT_CLEAN) {
          regeneration = 'idle'
          set('engine.dpfInterval', get('engine.dpfInterval') * 0.8 + distance * 0.2)
          set('engine.dpfAsh', get('engine.dpfAsh') + 0.05)
          set('engine.dpfDistance', 0)
          set('engine.dpfRegenerations', get('engine.dpfRegenerations') + 1)
        } else set('engine.dpfDistance', distance)
        set('engine.dpfRegeneration', regeneration)
        set('engine.dpfSoot', soot)
        set('engine.dpfPressure', (airMass / 500) * (50 + soot * 4 + get('engine.dpfAsh')))
      },
      commands: {
        'engine.setStopStart': ({ enabled }, { get, setInput }) => {
          if (get('power.terminal') !== 'on') return 'contact coupé'
          setInput('stopStartButton', enabled)
        },
      },
    }
  },
})
