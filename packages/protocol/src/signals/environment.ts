import { bool, num, oneOf } from '../fields'
import { broadcast, derived, signal } from '../source'

export const environment = {
  'environment.outsideTemperature': signal(num('Température extérieure', { unit: '°C', min: -40, max: 50, step: 0.5, default: 15 }), broadcast('0x2CA', 'bench'), 1),
  'environment.rain': signal(num('Intensité de pluie', { unit: '%', min: 0, max: 100 }), broadcast('0x226'), 1),
  'environment.wipers': signal(oneOf('Essuie-glaces', ['off', 'single', 'auto', 'slow', 'fast']), broadcast('0x2A6'), 5),
  'environment.wiping': signal(bool('Balais en mouvement'), broadcast('0x252'), 10),
  'environment.brightness': signal(num('Luminosité extérieure', { unit: '%', min: 0, max: 100, default: 80 }), broadcast('0x314'), 1),
  'environment.sun': signal(num('Ensoleillement', { unit: '%', min: 0, max: 100, default: 40 }), broadcast('0x32E'), 1),
  'environment.night': signal(bool('Nuit'), broadcast('0x314'), 1),
  'environment.iceRisk': signal(bool('Risque de verglas'), derived('environment.outsideTemperature <= 3 °C'), 1),
  'environment.pressure': signal(num('Pression atmosphérique', { unit: 'hPa', min: 500, max: 1100, default: 1013 }), broadcast('0x1D0'), 0.2),
  'environment.washer': signal(bool('Lave-glace actionné'), broadcast('0x2A6'), 5),
}
