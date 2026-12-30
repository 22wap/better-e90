import { signalKeys, signals, type Field, type Signal, type SignalKey, type SignalValue } from '@e90/protocol'

/** Values worth choosing that the protocol does not carry as such. */
const derivedKeys = ['engine.boost', 'engine.boostAim', 'engine.powerCh'] as const
export type DerivedKey = (typeof derivedKeys)[number]
export type ReadingKey = SignalKey | DerivedKey

export const readingDomains = {
  drive: 'Conduite',
  engine: 'Moteur',
  trip: 'Trajet',
  alerts: 'Entretien',
  power: 'Électricité',
  environment: 'Extérieur',
  climate: 'Climatisation',
  body: 'Carrosserie',
  lights: 'Éclairage',
  controls: 'Boutons',
  parking: 'Stationnement',
}
export type ReadingDomain = keyof typeof readingDomains

/** When a value deserves a look: out of these limits, or one of these states. */
export type Caution = { above?: number; below?: number; states?: readonly (string | boolean)[] }

export type Reading = {
  key: ReadingKey
  domain: ReadingDomain
  label: string
  /** The protocol's name, to choose among all the others. */
  fullName: string
  unit: string
  kind: Field['kind']
  /** What a gauge or an axis shows: narrower than what the protocol allows. Only means something for a number. */
  min: number
  max: number
  digits: 0 | 1 | 2
  /** Highest rate. */
  hz: number
  caution: Caution
  /** French names of the options of an `enum`. */
  options: Readonly<Record<string, string>>
}

type EnumKey = { [K in SignalKey]: (typeof signals)[K]['kind'] extends 'enum' ? K : never }[SignalKey]

const options: { readonly [K in EnumKey]: Readonly<Record<SignalValue<K>, string>> } = {
  'power.terminal': { off: 'Coupé', keyIn: 'Clé insérée', accessory: 'Accessoires', on: 'Mis', cranking: 'Démarreur' },
  'drive.direction': { stopped: 'À l’arrêt', forward: 'Marche avant', backward: 'Marche arrière' },
  'drive.gear': { N: 'N', R: 'R', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' },
  'drive.stability': { on: 'Prêt', intervening: 'En action', dtc: 'Mode DTC', off: 'Désactivé' },
  'engine.state': { stopped: 'Arrêté', starting: 'Démarre', running: 'Tourne' },
  'engine.dpfRegeneration': { idle: 'Au repos', requested: 'Demandée', active: 'En cours', interrupted: 'Interrompue' },
  'body.lock': { unlocked: 'Ouverte', driverOnly: 'Porte conducteur', locked: 'Verrouillée', secured: 'Sécurisée' },
  'body.remoteButton': { none: 'Aucun', unlock: 'Ouvrir', lock: 'Fermer', boot: 'Coffre' },
  'body.alarm': { off: 'Coupée', armed: 'Armée', triggered: 'Déclenchée' },
  'body.keyBattery': { good: 'Bonne', low: 'Faible', empty: 'Vide' },
  'lights.switch': { off: 'Éteints', parking: 'Veilleuses', auto: 'Automatique', on: 'Allumés' },
  'lights.indicator': { off: 'Éteints', left: 'Gauche', right: 'Droite', hazard: 'Détresse' },
  'lights.stalk': { none: 'Au repos', left: 'Gauche', right: 'Droite', high: 'Feux de route', flash: 'Appel de phares' },
  'climate.recirculation': { off: 'Arrêt', auto: 'Automatique', on: 'Marche' },
  'environment.wipers': { off: 'Arrêt', single: 'Un balayage', auto: 'Automatique', slow: 'Lents', fast: 'Rapides' },
  'alerts.brakePadSensor': { ok: 'Bon état', first: 'Bientôt usées', worn: 'Usées' },
  'controls.wheelButton': { none: 'Aucun', volumeUp: 'Volume +', volumeDown: 'Volume −', next: 'Suivant', previous: 'Précédent', phone: 'Téléphone', voice: 'Voix' },
}

type Refinement = Partial<Pick<Reading, 'label' | 'min' | 'max' | 'digits' | 'caution'>>

const alarming: Refinement = { caution: { states: [true] } }
const service = (max: number): Refinement => ({ min: 0, max, caution: { below: 1000 } })

/** Shorter names than the protocol's, ranges worth drawing on this car, and limits of what is normal. */
const refinements: { readonly [K in ReadingKey]?: Refinement } = {
  'drive.speed': { max: 220, digits: 0 },
  'drive.displayedSpeed': { max: 220, digits: 0 },
  'drive.accelerationLong': { min: -10, max: 5, digits: 1 },
  'drive.accelerationLat': { min: -10, max: 10, digits: 1 },
  'drive.yawRate': { label: 'Lacet', min: -40, max: 40, digits: 0 },
  'drive.wheelFrontLeft': { label: 'Roue AV G' },
  'drive.wheelFrontRight': { label: 'Roue AV D' },
  'drive.wheelRearLeft': { label: 'Roue AR G' },
  'drive.wheelRearRight': { label: 'Roue AR D' },
  'drive.brakePressureFrontLeft': { label: 'Frein AV G', max: 100 },
  'drive.brakePressureFrontRight': { label: 'Frein AV D', max: 100 },
  'drive.brakePressureRearLeft': { label: 'Frein AR G', max: 100 },
  'drive.brakePressureRearRight': { label: 'Frein AR D', max: 100 },
  'drive.steeringAngle': { label: 'Volant', min: -540, max: 540 },
  'drive.acceleratorPedal': { label: 'Accélérateur', digits: 0 },
  'drive.brakePressure': { label: 'Frein', max: 100 },
  'drive.stability': { caution: { states: ['intervening', 'dtc', 'off'] } },
  'engine.rpm': { caution: { above: 4600 } },
  'engine.boost': { digits: 2 },
  'engine.boostAim': { digits: 2 },
  'engine.coolantTemperature': { label: 'Eau', min: 40, max: 130, digits: 0, caution: { above: 112 } },
  'engine.oilTemperature': { label: 'Huile', min: 40, max: 150, digits: 0, caution: { above: 130 } },
  'engine.oilLevel': { digits: 0, max: 75, caution: { below: 25 } },
  'engine.fuelTemperature': { label: 'Température du gazole', min: 0, max: 100, digits: 0 },
  'engine.railPressure': { label: 'Rampe', max: 1800 },
  'engine.railTarget': { label: 'Rampe visée', max: 1800 },
  'engine.chargeAirTemperature': { label: 'Air du turbo', min: 0, max: 100, digits: 0 },
  'engine.airMass': { max: 600 },
  'engine.exhaustTemperature': { label: 'Gaz avant filtre', min: 0, max: 800 },
  'engine.catalystTemperature': { label: 'Gaz catalyseur', min: 0, max: 800 },
  'engine.dpfSoot': { label: 'Suie', max: 40, caution: { above: 28 } },
  'engine.dpfAsh': { label: 'Cendres', digits: 0 },
  'engine.dpfPressure': { label: 'Pression du filtre', max: 300 },
  'engine.dpfDistance': { label: 'Depuis la dernière régénération', max: 1000 },
  'engine.dpfInterval': { label: 'Intervalle habituel', max: 1000 },
  'engine.dpfRegeneration': { label: 'Régénération', caution: { states: ['active', 'interrupted'] } },
  'engine.dpfRemaining': { label: 'Vie du filtre' },
  'trip.fuelLevel': { digits: 1, caution: { below: 8 } },
  'trip.range': { max: 1200, caution: { below: 80 } },
  'trip.consumptionNow': { label: 'Instantanée', max: 25 },
  'trip.consumptionAverage': { label: 'Moyenne', max: 25 },
  'trip.fuelRate': { label: 'Débit de gazole', max: 25 },
  'trip.speedAverage': { digits: 0, max: 220 },
  'trip.distance': { max: 1000 },
  'trip.fuelReserve': alarming,
  'power.batteryVoltage': { min: 10, caution: { below: 11.8 } },
  'power.batteryCurrent': { min: -100, max: 100, digits: 0 },
  'power.alternatorCurrent': { max: 180 },
  'power.clock': { label: 'Heure de la voiture' },
  'environment.iceRisk': alarming,
  'environment.outsideTemperature': { min: -20, max: 45, caution: { below: 3 } },
  'alerts.tyrePressure': { label: 'Pneu dégonflé', ...alarming },
  'alerts.seatbelt': { label: 'Ceinture à attacher', ...alarming },
  'alerts.coolantLow': { label: 'Eau du moteur basse', ...alarming },
  'alerts.washerFluidLow': alarming,
  'alerts.brakeFluidLow': alarming,
  'alerts.oilPressureLow': alarming,
  'alerts.checkControl': { label: 'Alertes' },
  'alerts.serviceOilDistance': service(30000),
  'alerts.serviceBrakeFrontDistance': service(100000),
  'alerts.serviceBrakeRearDistance': service(100000),
  'alerts.brakePadSensor': { label: 'Usure des plaquettes', caution: { states: ['first', 'worn'] } },
  'body.keyBattery': { caution: { states: ['low', 'empty'] } },
}

const digitsOf = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2)

function reading(key: ReadingKey, field: Field, hz: number): Reading {
  const number = field.kind === 'number' ? field : null
  // Straight apostrophes in the protocol, and remarks that only matter to who reads it.
  const name = field.label.replaceAll("'", '’').replace(/ \(.*\)$/, '')
  return {
    key,
    domain: key.slice(0, key.indexOf('.')) as ReadingDomain,
    label: name,
    fullName: name,
    unit: number?.unit ?? '',
    kind: field.kind,
    min: number?.min ?? 0,
    max: number?.max ?? 1,
    digits: digitsOf(number?.step ?? 1),
    hz,
    caution: {},
    options: key in options ? options[key as EnumKey] : {},
    ...refinements[key],
  }
}

const boost = (label: string): Field => ({ kind: 'number', label, unit: 'bar', min: -0.2, max: 1.6, step: 0.01, default: 0 })
const derived: Record<DerivedKey, Field> = {
  'engine.boost': boost('Turbo'),
  'engine.boostAim': boost('Turbo visé'),
  'engine.powerCh': { kind: 'number', label: 'Puissance', unit: 'ch', min: -40, max: 160, step: 1, default: 0 },
}

export const readings = Object.fromEntries([
  ...signalKeys.map(key => [key, reading(key, signals[key], (signals[key] as Signal).hz)]),
  ...derivedKeys.map(key => [key, reading(key, derived[key], 10)]),
]) as Readonly<Record<ReadingKey, Reading>>

export const isReadingKey = (key: string): key is ReadingKey => Object.hasOwn(readings, key)

export function needsCare({ caution: { above, below, states } }: Reading, value: unknown) {
  // The car only lists what is wrong.
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'number') return (above !== undefined && value > above) || (below !== undefined && value < below)
  return states?.includes(value as string | boolean) === true
}
