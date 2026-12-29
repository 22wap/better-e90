import { expect, test } from 'bun:test'
import { checkControl } from '@e90/protocol'
import { findTelltales, type Signs } from '../src/notifications/telltales'

const quiet: Signs = {
  rolling: false,
  ignition: false,
  open: [],
  driverUnbelted: false,
  passengerUnbelted: false,
  handbrake: false,
  alerts: [],
  oilPressureLow: false,
  coolantLow: false,
  brakeFluidLow: false,
  tyrePressure: false,
  fuelReserve: false,
}
const lit = (signs: Partial<Signs>) => findTelltales({ ...quiet, ...signs }).map(({ id, severity, label }) => `${severity} ${id}: ${label}`)
const alert = (number: number) => ({ number, severity: checkControl[number]!.severity })

test('nothing wrong, or nothing known, lights nothing', () => {
  expect(lit({})).toEqual([])
  expect(lit({ ignition: true, rolling: true })).toEqual([])
})

test('the belt matters from the ignition on, and becomes serious when rolling', () => {
  expect(lit({ driverUnbelted: true })).toEqual([])
  expect(lit({ driverUnbelted: true, ignition: true })).toEqual(['warning belt: Ceinture'])
  expect(lit({ driverUnbelted: true, ignition: true, rolling: true })).toEqual(['stop belt: Ceinture'])
  expect(lit({ passengerUnbelted: true, ignition: true })).toEqual(['warning belt: Ceinture passager'])
})

test('what is open is named while there is only one, ignition on or not', () => {
  expect(lit({ open: ['rearLeft'] })).toEqual(['warning doors: Porte arrière gauche'])
  expect(lit({ open: ['frontLeft', 'rearLeft', 'boot'], rolling: true })).toEqual(['stop doors: 2 portes', 'warning boot: Coffre'])
})

test('the most severe comes first, and one cause told twice by the car is one symbol', () => {
  expect(lit({ ignition: true, fuelReserve: true, alerts: [alert(275), alert(212)], oilPressureLow: true, handbrake: true })).toEqual([
    'stop oil: Pression d’huile',
    'warning fuel: Réserve',
  ])
  expect(lit({ coolantLow: true, alerts: [alert(166), alert(39)] })).toEqual(['stop coolant: Surchauffe'])
})

// Their notification goes away from the home after a while: without a symbol, nothing would be left of an order to stop.
test('every order to stop has its symbol', () => {
  const silent = Object.keys(checkControl)
    .map(Number)
    .filter(number => number !== 18 && checkControl[number]!.severity === 'stop' && !lit({ alerts: [alert(number)] }).length)
  expect(silent).toEqual([])
})
