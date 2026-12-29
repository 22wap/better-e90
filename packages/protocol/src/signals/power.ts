import { bool, num, oneOf, text } from '../fields'
import { broadcast, dde, derived, signal } from '../source'

export const power = {
  'power.terminal': signal(oneOf('Contact', ['off', 'keyIn', 'accessory', 'on', 'cranking']), broadcast('0x130', 'bench'), 10),
  'power.awake': signal(bool('Voiture réveillée'), derived('any broadcast frame'), 2),
  'power.batteryVoltage': signal(num('Tension batterie', { unit: 'V', min: 6, max: 16, step: 0.1, default: 12.6 }), broadcast('0x3B4'), 1),
  'power.batteryCurrent': signal(num('Courant batterie', { unit: 'A', min: -200, max: 200, step: 0.5 }), dde('0x01B2'), 1),
  'power.batteryTemperature': signal(num('Température batterie', { unit: '°C', min: -40, max: 80, step: 0.5, default: 15 }), dde('0x01B8'), 0.2),
  'power.clock': signal(text('Date et heure de la voiture', '2026-01-01T12:00:00'), broadcast('0x2F8', 'bench'), 1),
  'power.alternatorLoad': signal(num("Charge de l'alternateur", { unit: '%', min: 0, max: 100 }), broadcast('0x1B6'), 1),
  'power.alternatorCurrent': signal(num("Courant de l'alternateur", { unit: 'A', min: 0, max: 254 }), broadcast('0x1B6'), 1),
  'power.keyNumber': signal(num('Clé utilisée (0 = aucune)', { min: 0, max: 10 }), broadcast('0x130'), 1),
}
