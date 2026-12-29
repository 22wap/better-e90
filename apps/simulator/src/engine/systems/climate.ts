import { bool, num, oneOf, type SignalValue } from '@e90/protocol'
import { approach, defineSystem, type Context } from '../system'

/** Heat stored by the cabin air and its light trim, then by seats and dashboard, in J/K. */
const AIR_CAPACITY = 12_000
const TRIM_CAPACITY = 90_000
/** Heat passed per degree of difference, in W/K. */
const TRIM_EXCHANGE = 80
const BODY_LOSS = 50
const OPEN_DOOR_LOSS = 120
/** Full sun through the glass, in W. Most of it lands on the trim. */
const FULL_SUN = 1000
const SUN_ON_TRIM = 0.7
/** Blown air carries this much heat per fan level, in W/K. */
const FAN_LEVEL_FLOW = 20
const TOP_FAN = 7

/** How hard the control pushes per degree away from the setpoint, in W/K. */
const REACTION = 400
/** The two ends of the temperature knob ask for all the cold or all the heat there is. */
const FULL_DEMAND = 9000
const COLDEST_EVAPORATOR = 3.5
/** The compressor would freeze the evaporator in colder air. */
const COMPRESSOR_ABOVE = 2
/** How much hotter than outside air the condenser runs, in K, plus its share per watt taken from the blown air. */
const CONDENSER_EXCESS = 24
const CONDENSER_EXCESS_PER_WATT = 0.001
const HOTTEST_AIR = 60
const DEFROST_AIR = 45

const REAR_DEFROST_SECONDS = 600
const RESIDUAL_SECONDS = 900
const RESIDUAL_FAN = 2

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
/** Pressure in bar of R134a when liquid and gas share the circuit at this temperature. */
const refrigerantPressure = (temperature: number) => 3 * Math.exp(0.031 * temperature)
const isIgnitionOn = (terminal: SignalValue<'power.terminal'>) => terminal === 'on' || terminal === 'cranking'
const setpoint = (label: string) => num(label, { unit: '°C', min: 16, max: 28, step: 0.5, default: 21 })

const inputs = {
  power: bool('Climatisation', true),
  auto: bool('Mode automatique', true),
  setpointLeft: setpoint('Consigne conducteur'),
  setpointRight: setpoint('Consigne passager'),
  fan: num('Ventilation manuelle', { min: 0, max: TOP_FAN }),
  compressor: bool('Compresseur autorisé', true),
  maxCooling: bool('Froid maximum'),
  recirculation: oneOf('Recyclage', ['off', 'auto', 'on'], 'auto'),
  airWindscreen: bool('Air vers le pare-brise'),
  airFace: bool('Air vers le visage'),
  airFeet: bool('Air vers les pieds'),
  defrostFront: bool('Dégivrage pare-brise'),
  defrostRear: bool('Dégivrage lunette'),
  residualHeat: bool('Chaleur résiduelle'),
}
type Climate = Context<typeof inputs>

export const climate = defineSystem({
  name: 'climate',
  label: 'Climatisation',
  inputs,
  create() {
    let trim: number | null = null
    let blown = 0
    let flap = 0
    let ignition = false
    let ignitionOffFor = 0
    let rearDefrostFor = 0

    let autoFan = 1
    let sinceFanChange = 0
    let autoAir: 'face' | 'mixed' | 'feet' = 'face'
    let autoWindscreen = false

    /** The handles at the previous step: a difference means that somebody touched one. */
    const seen = {
      power: true,
      auto: true,
      fan: 0,
      airWindscreen: false,
      airFace: false,
      airFeet: false,
      maxCooling: false,
      defrostFront: false,
    }

    const setAir = ({ setInput }: Climate, windscreen: boolean, face: boolean, feet: boolean) => {
      setInput('airWindscreen', windscreen)
      setInput('airFace', face)
      setInput('airFeet', feet)
    }

    /** Lets go of the manual fan and air handles, so that moving one again is always noticed. */
    const resumeAuto = (ctx: Climate) => {
      ctx.setInput('auto', true)
      ctx.setInput('fan', 0)
      setAir(ctx, false, false, false)
    }

    /** What automatic mode would do now, for a heating (positive) or cooling need in watts. */
    const chooseAutomatic = (need: number, outside: number, coolant: number, dt: number) => {
      const wanted = clamp(1.5 + Math.abs(need) / 800, 1, TOP_FAN)
      // Blowing hard before the water is warm would only throw cold air at people.
      const useful = need > 0 ? Math.min(wanted, Math.max(1, 1 + (coolant - 20) / 10)) : wanted
      sinceFanChange += dt
      if (sinceFanChange > 0.6 && Math.abs(useful - autoFan) > 0.7) {
        autoFan += Math.sign(useful - autoFan)
        sinceFanChange = 0
      }
      if (need > (autoAir === 'feet' ? 300 : 600)) autoAir = 'feet'
      else if (need < (autoAir === 'face' ? -300 : -600)) autoAir = 'face'
      else autoAir = 'mixed'
      autoWindscreen = autoAir === 'feet' && outside < 5
    }

    const followDriver = (ctx: Climate) => {
      const { inputs, setInput } = ctx
      const power = inputs.power
      const powerTouched = power !== seen.power
      const fan = Math.round(inputs.fan)
      const fanTouched = fan !== seen.fan
      const airTouched = inputs.airWindscreen !== seen.airWindscreen || inputs.airFace !== seen.airFace || inputs.airFeet !== seen.airFeet
      const autoPressed = inputs.auto && !seen.auto
      const defrostPressed = inputs.defrostFront && !seen.defrostFront
      const maxPressed = inputs.maxCooling && !seen.maxCooling && !defrostPressed
      const touched = fanTouched || airTouched || autoPressed

      if (autoPressed) resumeAuto(ctx)
      else if (touched || inputs.auto !== seen.auto) {
        // Leaving automatic mode freezes whatever the driver did not touch.
        if (seen.auto && !fanTouched) setInput('fan', autoFan)
        if (seen.auto && !airTouched) setAir(ctx, autoWindscreen, autoAir !== 'feet', autoAir !== 'face')
        setInput('auto', false)
      }
      if ((touched || maxPressed) && !defrostPressed) setInput('defrostFront', false)
      if ((touched || defrostPressed) && !maxPressed) setInput('maxCooling', false)
      if (touched || defrostPressed || maxPressed) setInput('power', !(fanTouched && fan === 0) || autoPressed)
      if (powerTouched) setInput('power', power)

      seen.power = inputs.power
      seen.auto = inputs.auto
      seen.fan = Math.round(inputs.fan)
      seen.airWindscreen = inputs.airWindscreen
      seen.airFace = inputs.airFace
      seen.airFeet = inputs.airFeet
      seen.maxCooling = inputs.maxCooling
      seen.defrostFront = inputs.defrostFront
    }

    const residualHeatRefusal = (get: Climate['get']) => {
      if (isIgnitionOn(get('power.terminal'))) return 'contact mis'
      if (ignitionOffFor > RESIDUAL_SECONDS) return 'contact coupé depuis trop longtemps'
      if (get('engine.coolantTemperature') < (get('climate.residualHeat') ? 40 : 50)) return 'moteur trop froid'
      if (get('environment.outsideTemperature') >= 25) return 'il fait assez chaud dehors'
    }

    return {
      step(ctx) {
        const { dt, get, set, inputs, setInput } = ctx
        const outside = get('environment.outsideTemperature')
        const sun = (get('environment.sun') / 100) * FULL_SUN
        const coolant = get('engine.coolantTemperature')

        // The car has been parked in this weather for hours before the simulation starts.
        if (trim === null) {
          set('climate.cabinTemperature', outside + sun / BODY_LOSS)
          trim = get('climate.cabinTemperature') + (SUN_ON_TRIM * sun) / TRIM_EXCHANGE
          set('climate.evaporatorTemperature', get('climate.cabinTemperature'))
          set('climate.refrigerantPressure', refrigerantPressure(outside))
          blown = get('climate.cabinTemperature')
        }
        const cabin = get('climate.cabinTemperature')

        const left = Math.round(inputs.setpointLeft * 2) / 2
        const right = Math.round(inputs.setpointRight * 2) / 2
        const needAt = (setpoint: number) => {
          if (setpoint === 16) return -FULL_DEMAND
          if (setpoint === 28) return FULL_DEMAND
          return BODY_LOSS * (setpoint - outside) - sun + REACTION * (setpoint - cabin)
        }
        const needLeft = needAt(left)
        const needRight = needAt(right)
        const need = (needLeft + needRight) / 2
        chooseAutomatic(need, outside, coolant, dt)
        followDriver(ctx)

        const wasIgnitionOn = ignition
        ignition = isIgnitionOn(get('power.terminal'))
        ignitionOffFor = ignition ? 0 : ignitionOffFor + dt
        rearDefrostFor = inputs.defrostRear && ignition ? rearDefrostFor + dt : 0
        if (rearDefrostFor > REAR_DEFROST_SECONDS) setInput('defrostRear', false)
        if (wasIgnitionOn && !ignition) {
          setInput('defrostRear', false)
          setInput('defrostFront', false)
          setInput('maxCooling', false)
        }
        if (inputs.residualHeat && residualHeatRefusal(get)) setInput('residualHeat', false)

        const residual = inputs.residualHeat
        const active = ignition && inputs.power
        const on = active || residual
        const defrost = active && inputs.defrostFront
        const maxCooling = active && inputs.maxCooling
        const auto = active && inputs.auto && !defrost && !maxCooling
        if (!on) autoFan = 1
        const chosenFan = auto ? autoFan : Math.max(1, Math.round(inputs.fan))
        const fan = !on ? 0 : residual ? RESIDUAL_FAN : defrost || maxCooling ? TOP_FAN : chosenFan
        const recirculation = defrost ? 'off' : maxCooling ? 'on' : inputs.recirculation
        const compressor =
          active && (inputs.compressor || maxCooling) && get('engine.state') === 'running' && outside > COMPRESSOR_ABOVE

        set('climate.on', on)
        set('climate.setpointLeft', left)
        set('climate.setpointRight', right)
        set('climate.fan', fan)
        set('climate.auto', auto)
        set('climate.compressor', compressor)
        set('climate.maxCooling', maxCooling)
        set('climate.recirculation', recirculation)
        set('climate.defrostFront', defrost)
        set('climate.defrostRear', ignition && inputs.defrostRear)
        set('climate.residualHeat', residual)
        if (auto) {
          set('climate.airWindscreen', autoWindscreen)
          set('climate.airFace', autoAir !== 'feet')
          set('climate.airFeet', autoAir !== 'face')
        } else {
          const manual = active && !defrost && !maxCooling
          const nothingChosen = !inputs.airWindscreen && !inputs.airFace && !inputs.airFeet
          set('climate.airWindscreen', defrost || (manual && inputs.airWindscreen))
          set('climate.airFace', maxCooling || (manual && (inputs.airFace || nothingChosen)))
          set('climate.airFeet', residual || (manual && inputs.airFeet))
        }

        const flow = fan * FAN_LEVEL_FLOW
        const recycles = recirculation === 'on' || (recirculation === 'auto' && active && need < -3000)
        flap = approach(flap, recycles ? 0.9 : 0, 3, dt)
        const intake = outside + flap * (cabin - outside)

        let evaporator = get('climate.evaporatorTemperature')
        if (compressor) {
          const capacity = 3200 + 2300 * clamp((get('engine.rpm') - 800) / 1700, 0, 1)
          evaporator = approach(evaporator, Math.min(intake, Math.max(COLDEST_EVAPORATOR, intake - capacity / flow)), 10, dt)
        } else evaporator = on ? approach(evaporator, intake, 90 / fan, dt) : approach(evaporator, cabin, 900, dt)
        set('climate.evaporatorTemperature', evaporator)

        const heatTaken = flow * Math.max(0, intake - evaporator)
        const condenser = compressor ? outside + CONDENSER_EXCESS + CONDENSER_EXCESS_PER_WATT * heatTaken : outside
        const pressure = approach(get('climate.refrigerantPressure'), refrigerantPressure(condenser), compressor ? 5 : 40, dt)
        set('climate.refrigerantPressure', pressure)

        const hottest = Math.max(evaporator, Math.min(HOTTEST_AIR, evaporator + 0.8 * (coolant - evaporator)))
        if (on) {
          const wanted = maxCooling
            ? evaporator
            : defrost
              ? clamp(DEFROST_AIR, evaporator, hottest)
              : (clamp(left + needLeft / flow, evaporator, hottest) + clamp(right + needRight / flow, evaporator, hottest)) / 2
          blown = approach(blown, wanted, 3, dt)
        } else blown = cabin
        set('climate.ventTemperature', blown)

        const openWindows =
          (get('body.windowFrontLeft') + get('body.windowFrontRight') + get('body.windowRearLeft') + get('body.windowRearRight')) / 100
        const openDoors =
          Number(get('body.doorFrontLeft')) +
          Number(get('body.doorFrontRight')) +
          Number(get('body.doorRearLeft')) +
          Number(get('body.doorRearRight'))
        const loss = BODY_LOSS + openWindows * (25 + 2.5 * get('drive.speed')) + openDoors * OPEN_DOOR_LOSS
        const fromTrim = TRIM_EXCHANGE * (trim - cabin)
        const gained = loss * (outside - cabin) + flow * (blown - cabin) + (1 - SUN_ON_TRIM) * sun + fromTrim
        set('climate.cabinTemperature', cabin + (gained / AIR_CAPACITY) * dt)
        trim += ((SUN_ON_TRIM * sun - fromTrim) / TRIM_CAPACITY) * dt
      },
      commands: {
        'climate.setTemperature': ({ side, temperature }, { get, setInput }) => {
          if (!isIgnitionOn(get('power.terminal'))) return 'contact coupé'
          if (side !== 'right') setInput('setpointLeft', temperature)
          if (side !== 'left') setInput('setpointRight', temperature)
        },
        'climate.setFan': ({ level }, { get, setInput }) => {
          if (!isIgnitionOn(get('power.terminal'))) return 'contact coupé'
          const fan = Math.round(level)
          setInput('power', fan > 0)
          if (fan === 0) return
          setInput('fan', fan)
          setInput('defrostFront', false)
          setInput('maxCooling', false)
        },
        'climate.press': ({ button }, ctx) => {
          const { get, inputs, setInput } = ctx
          if (button === 'residualHeat') {
            const refusal = inputs.residualHeat ? undefined : residualHeatRefusal(get)
            if (!refusal) setInput('residualHeat', !inputs.residualHeat)
            return refusal
          }
          if (button === 'off' && inputs.residualHeat) return setInput('residualHeat', false)
          if (!isIgnitionOn(get('power.terminal'))) return 'contact coupé'

          switch (button) {
            case 'off':
              return setInput('power', false)
            case 'defrostRear':
              return setInput('defrostRear', !inputs.defrostRear)
            case 'recirculation':
              if (inputs.power && (inputs.defrostFront || inputs.maxCooling)) return 'imposé par le dégivrage ou le froid maximum'
              return setInput('recirculation', ({ off: 'auto', auto: 'on', on: 'off' } as const)[inputs.recirculation])
            case 'compressor':
              if (!inputs.power) return 'climatisation éteinte'
              setInput('maxCooling', false)
              return setInput('compressor', !inputs.compressor)
            case 'auto':
              resumeAuto(ctx)
              setInput('defrostFront', false)
              setInput('maxCooling', false)
              return setInput('power', true)
            case 'maxCooling':
            case 'defrostFront': {
              const start = !(inputs.power && inputs[button])
              setInput('defrostFront', start && button === 'defrostFront')
              setInput('maxCooling', start && button === 'maxCooling')
              return setInput('power', true)
            }
            default: {
              const windscreen = get('climate.airWindscreen') !== (button === 'windscreen')
              const face = get('climate.airFace') !== (button === 'face')
              const feet = get('climate.airFeet') !== (button === 'feet')
              // The air has to come out somewhere: the last open outlet stays open.
              if (windscreen || face || feet) setAir(ctx, windscreen, face, feet)
              setInput('defrostFront', false)
              setInput('maxCooling', false)
              return setInput('power', true)
            }
          }
        },
      },
    }
  },
})
