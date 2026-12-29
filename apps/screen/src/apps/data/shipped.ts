import type { Page, Widget } from './pages'

type Placed = [x: number, y: number, w: number, h: number, widget: Pick<Widget, 'kind'> & Partial<Widget>]

const page = (id: number, name: string, placed: Placed[]): Page => ({
  id,
  name,
  widgets: placed.map(([x, y, w, h, widget], index) => ({ keys: [], ...widget, id: index + 1, x, y, w, h })),
})

export const shippedPages = (): Page[] => [
  page(1, 'Pilotage', [
    [0, 0, 8, 6, { kind: 'curve', seconds: 60, keys: ['drive.speed', 'drive.acceleratorPedal', 'drive.brakePressure', 'drive.steeringAngle'] }],
    [8, 0, 4, 4, { kind: 'circle' }],
    [8, 4, 2, 2, { kind: 'sprint' }],
    [10, 4, 2, 2, { kind: 'peaks', keys: ['drive.speed', 'engine.powerCh', 'engine.boost'] }],
  ]),
  page(2, 'Consommation', [
    [0, 0, 3, 2, { kind: 'value', keys: ['trip.consumptionNow'] }],
    [0, 2, 3, 2, { kind: 'value', keys: ['trip.consumptionAverage'] }],
    [3, 0, 9, 4, { kind: 'curve', seconds: 300, keys: ['trip.consumptionNow', 'trip.consumptionAverage', 'drive.speed'] }],
    [0, 4, 4, 2, { kind: 'gauge', shape: 'bar', keys: ['trip.fuelLevel'] }],
    [4, 4, 2, 2, { kind: 'value', keys: ['trip.range'] }],
    [6, 4, 3, 2, { kind: 'rows', title: 'Trajet', keys: ['trip.distance', 'trip.duration', 'trip.speedAverage'] }],
    [9, 4, 3, 2, { kind: 'rows', title: 'Moteur', keys: ['trip.fuelRate', 'engine.load', 'environment.outsideTemperature'] }],
  ]),
  page(3, 'Moteur', [
    [0, 0, 3, 3, { kind: 'gauge', shape: 'arc', keys: ['engine.coolantTemperature'] }],
    [3, 0, 3, 3, { kind: 'gauge', shape: 'arc', keys: ['engine.oilTemperature'] }],
    [6, 0, 3, 3, { kind: 'gauge', shape: 'arc', keys: ['engine.boost', 'engine.boostAim'] }],
    [9, 0, 3, 3, { kind: 'gauge', shape: 'arc', keys: ['engine.railPressure', 'engine.railTarget'] }],
    [0, 3, 6, 3, { kind: 'curve', seconds: 60, keys: ['engine.boost', 'engine.boostAim'] }],
    [6, 3, 3, 1, { kind: 'gauge', shape: 'bar', keys: ['engine.powerCh'] }],
    [6, 4, 3, 1, { kind: 'gauge', shape: 'bar', keys: ['engine.torque'] }],
    [6, 5, 3, 1, { kind: 'gauge', shape: 'bar', keys: ['engine.load'] }],
    [9, 3, 3, 3, { kind: 'rows', title: 'Air et gaz', keys: ['engine.airMass', 'engine.chargeAirTemperature', 'engine.egrPosition', 'engine.turboActuator', 'engine.oilLevel'] }],
  ]),
  page(4, 'Filtre à particules', [
    [0, 0, 3, 4, { kind: 'gauge', shape: 'arc', keys: ['engine.dpfSoot'] }],
    [0, 4, 3, 2, { kind: 'value', keys: ['engine.dpfRegeneration'] }],
    [3, 0, 9, 4, { kind: 'curve', seconds: 600, keys: ['engine.exhaustTemperature', 'engine.catalystTemperature', 'engine.dpfSoot'] }],
    [3, 4, 5, 2, { kind: 'gauge', shape: 'bar', keys: ['engine.dpfDistance', 'engine.dpfInterval'] }],
    [8, 4, 4, 2, { kind: 'rows', title: 'Filtre', keys: ['engine.dpfPressure', 'engine.dpfRegenerations', 'engine.dpfRemaining'] }],
  ]),
  page(5, 'Santé', [
    [0, 0, 5, 4, { kind: 'alerts' }],
    [0, 4, 5, 2, { kind: 'faults' }],
    [
      5,
      0,
      4,
      4,
      {
        kind: 'rows',
        title: 'Niveaux et sécurité',
        keys: ['alerts.coolantLow', 'alerts.washerFluidLow', 'alerts.brakeFluidLow', 'alerts.oilPressureLow', 'alerts.tyrePressure', 'lights.failedBulbs', 'body.keyBattery'],
      },
    ],
    [9, 0, 3, 4, { kind: 'gauge', shape: 'arc', keys: ['power.batteryVoltage'] }],
    [5, 4, 4, 2, { kind: 'rows', title: 'Entretien', keys: ['alerts.serviceOilDistance', 'alerts.serviceBrakeFrontDistance', 'alerts.serviceBrakeRearDistance'] }],
    [9, 4, 3, 2, { kind: 'rows', title: 'Électricité', keys: ['power.batteryCurrent', 'power.alternatorLoad', 'power.batteryTemperature'] }],
  ]),
]
