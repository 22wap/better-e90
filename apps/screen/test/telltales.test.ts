import { expect, test } from 'bun:test'
import { checkControl } from '@e90/protocol'
import { findOpenings } from '../src/notifications/openings'
import { findTelltales, type Signs } from '../src/notifications/telltales'

const quiet: Signs = {
  rolling: false,
  ignition: false,
  open: [],
  driverUnbelted: false,
  passengerUnbelted: false,
  handbrake: false,
  alerts: [],
  fuelReserve: false,
}
const unknown = { frontLeft: null, frontRight: null, rearLeft: null, rearRight: null, bonnet: null, boot: null }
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

test('the instrument cluster speaks for a contact that says nothing, and only then', () => {
  expect(findOpenings(unknown, [{ number: 18 }, { number: 16 }])).toEqual(['rearLeft', 'bonnet'])
  expect(findOpenings({ ...unknown, bonnet: false, boot: true }, [{ number: 18 }])).toEqual(['boot'])
})

test('the most severe comes first, and one cause told twice by the car is one symbol', () => {
  expect(lit({ ignition: true, fuelReserve: true, alerts: [alert(275), alert(212)], handbrake: true })).toEqual([
    'stop oil: Pression d’huile',
    'warning fuel: Réserve',
  ])
  expect(lit({ alerts: [alert(166), alert(39)] })).toEqual(['stop coolant: Surchauffe'])
})

// Their notification goes away from the home after a while: without a symbol, nothing would be left of an order to stop.
test('every order to stop has its symbol', () => {
  const silent = Object.keys(checkControl)
    .map(Number)
    .filter(number => checkControl[number]!.severity === 'stop' && !lit({ alerts: [alert(number)], open: findOpenings(unknown, [{ number }]) }).length)
  expect(silent).toEqual([])
})
