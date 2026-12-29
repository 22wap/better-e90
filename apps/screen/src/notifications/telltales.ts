import type { CheckControlSeverity } from '@e90/protocol'
import { computed } from 'vue'
import {
  useAlerts,
  useBelts,
  useDoors,
  useFluids,
  useFuel,
  useHandbrake,
  useIgnition,
  useTyres,
  type Alert,
  type Opening,
} from '../car'
import { useStage } from '../stage/stage'
import { capitalise, openingNames } from './openings'

/** Among those of the same severity, what threatens lives comes before what threatens the engine. */
const order = ['bonnet', 'brakes', 'belt', 'doors', 'tyres', 'oil', 'coolant', 'battery', 'stop', 'handbrake', 'boot', 'engine', 'fuel'] as const

export type TelltaleId = (typeof order)[number]
export type Telltale = { id: TelltaleId; severity: Exclude<CheckControlSeverity, 'info'>; label: string }

/** Everything a telltale may come from. What the car does not say is not there. */
export type Signs = {
  rolling: boolean
  ignition: boolean
  open: readonly Opening[]
  driverUnbelted: boolean
  passengerUnbelted: boolean
  handbrake: boolean
  alerts: readonly Pick<Alert, 'number' | 'severity'>[]
  oilPressureLow: boolean
  coolantLow: boolean
  brakeFluidLow: boolean
  tyrePressure: boolean
  fuelReserve: boolean
}

/** Which symbol a message of the car lights, and its few words. The others are only told and counted. */
const symbols: Readonly<Record<number, readonly [TelltaleId, string]>> = {
  27: ['oil', 'Niveau d’huile'],
  28: ['oil', 'Niveau d’huile'],
  29: ['engine', 'Moteur'],
  30: ['engine', 'Moteur'],
  31: ['engine', 'Moteur'],
  33: ['engine', 'Moteur'],
  34: ['engine', 'Moteur'],
  39: ['coolant', 'Surchauffe'],
  42: ['brakes', 'Freins'],
  46: ['belt', 'Ceinture'],
  49: ['engine', 'Filtre à particules'],
  50: ['tyres', 'Pneus non surveillés'],
  55: ['handbrake', 'Frein à main'],
  63: ['tyres', 'Crevaison'],
  71: ['brakes', 'Plaquettes de frein'],
  74: ['brakes', 'Liquide de frein'],
  91: ['belt', 'Ceinture'],
  166: ['coolant', 'Refroidissement'],
  207: ['stop', 'Électronique'],
  212: ['oil', 'Pression d’huile'],
  213: ['battery', 'Batterie'],
  220: ['battery', 'Batterie'],
  229: ['battery', 'Batterie'],
  231: ['stop', 'Éclairage'],
  257: ['coolant', 'Moteur chaud'],
  275: ['fuel', 'Réserve'],
  286: ['fuel', 'Réserve'],
  304: ['battery', 'Batterie'],
  305: ['battery', 'Batterie'],
  306: ['battery', 'Batterie'],
  308: ['brakes', 'Freins'],
  352: ['brakes', 'Freins chauds'],
  353: ['brakes', 'Freins chauds'],
}

/** What must be lit on the dashboard, most severe first. */
export function findTelltales(signs: Signs): Telltale[] {
  const lit = new Map<TelltaleId, Telltale>()
  function light(id: TelltaleId, severity: Telltale['severity'], label: string) {
    const known = lit.get(id)
    if (!known || (severity === 'stop' && known.severity === 'warning')) lit.set(id, { id, severity, label })
  }
  /** Harmless at a standstill. */
  const danger = signs.rolling ? 'stop' : 'warning'

  if (signs.open.includes('bonnet')) light('bonnet', danger, 'Capot')
  if (signs.open.includes('boot')) light('boot', 'warning', 'Coffre')
  const doors = signs.open.filter(name => name !== 'bonnet' && name !== 'boot')
  if (doors.length) light('doors', danger, doors.length > 1 ? `${doors.length} portes` : capitalise(openingNames[doors[0]!]))

  if (signs.ignition || signs.rolling) {
    const both = signs.driverUnbelted && signs.passengerUnbelted
    if (signs.driverUnbelted || signs.passengerUnbelted) light('belt', danger, both ? 'Ceintures' : signs.driverUnbelted ? 'Ceinture' : 'Ceinture passager')
    if (signs.fuelReserve) light('fuel', 'warning', 'Réserve')
  }
  if (signs.handbrake && signs.rolling) light('handbrake', 'stop', 'Frein à main')

  for (const { number, severity } of signs.alerts) {
    const symbol = symbols[number]
    if (symbol && severity !== 'info') light(symbol[0], symbol[0] === 'belt' ? danger : severity, symbol[1])
  }
  if (signs.oilPressureLow) light('oil', 'stop', 'Pression d’huile')
  if (signs.brakeFluidLow) light('brakes', 'stop', 'Liquide de frein')
  if (signs.tyrePressure) light('tyres', 'stop', 'Crevaison')
  if (signs.coolantLow) light('coolant', 'warning', 'Refroidissement')

  const rank = ({ id, severity }: Telltale) => (severity === 'stop' ? 0 : order.length) + order.indexOf(id)
  return [...lit.values()].sort((a, b) => rank(a) - rank(b))
}

export function useTelltales() {
  const { movement } = useStage()
  const { on } = useIgnition()
  const { open } = useDoors()
  const { driver, passenger, passengerSeated } = useBelts()
  const { engaged } = useHandbrake()
  const { list } = useAlerts()
  const { oilPressureLow, coolantLow, brakeLow } = useFluids()
  const { pressureAlert } = useTyres()
  const { reserve } = useFuel()

  return computed(() =>
    findTelltales({
      rolling: movement.value === 'rolling',
      ignition: on.value,
      open: open.value,
      driverUnbelted: driver.value === false,
      passengerUnbelted: passengerSeated.value === true && passenger.value === false,
      handbrake: engaged.value === true,
      alerts: list.value ?? [],
      oilPressureLow: oilPressureLow.value === true,
      coolantLow: coolantLow.value === true,
      brakeFluidLow: brakeLow.value === true,
      tyrePressure: pressureAlert.value === true,
      fuelReserve: reserve.value === true,
    }),
  )
}
