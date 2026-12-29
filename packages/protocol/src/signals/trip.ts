import { bool, num } from '../fields'
import { broadcast, derived, signal } from '../source'

export const trip = {
  'trip.odometer': signal(num('Kilométrage', { unit: 'km', min: 0, max: 999999, default: 210000 }), broadcast('0x330'), 0.1),
  'trip.fuelLevel': signal(num('Carburant', { unit: 'L', min: 0, max: 61, step: 0.1, default: 38 }), broadcast('0x330', 'bench'), 0.1),
  'trip.fuelReserve': signal(bool('Réserve'), derived('trip.fuelLevel'), 1),
  'trip.range': signal(num('Autonomie', { unit: 'km', min: 0, max: 1500 }), broadcast('0x330', 'bench'), 0.1),
  'trip.consumptionNow': signal(num('Consommation instantanée', { unit: 'L/100 km', min: 0, max: 50, step: 0.1 }), derived('trip.fuelRate / drive.speed'), 5),
  'trip.fuelRate': signal(num('Débit de carburant', { unit: 'L/h', min: 0, max: 40, step: 0.1 }), broadcast('0x1D0', 'bench'), 5),
  'trip.consumptionAverage': signal(num('Consommation moyenne', { unit: 'L/100 km', min: 0, max: 50, step: 0.1, default: 5.9 }), derived('fuel used / distance'), 1),
  'trip.speedAverage': signal(num('Vitesse moyenne', { unit: 'km/h', min: 0, max: 260, step: 0.1 }), derived('distance / time'), 1),
  'trip.distance': signal(num('Distance du trajet', { unit: 'km', min: 0, max: 10000, step: 0.1 }), derived('drive.speed over time'), 1),
  'trip.duration': signal(num('Durée du trajet', { unit: 's', min: 0, max: 360000 }), derived('engine running time'), 1),
}
