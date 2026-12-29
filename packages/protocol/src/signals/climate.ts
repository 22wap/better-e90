import { bool, num, oneOf } from '../fields'
import { broadcast, diagnostic, signal } from '../source'

const setpoint = (label: string, frame: string) => signal(num(label, { unit: '°C', min: 16, max: 28, step: 0.5, default: 21 }), broadcast(frame, 'bench'), 2)

export const climate = {
  'climate.on': signal(bool('Climatisation en marche'), broadcast('0x2E6', 'assumed'), 2),
  'climate.setpointLeft': setpoint('Consigne conducteur', '0x2E6'),
  'climate.setpointRight': setpoint('Consigne passager', '0x2EA'),
  'climate.fan': signal(num('Ventilation', { min: 0, max: 7 }), broadcast('0x2E6', 'bench'), 2),
  'climate.auto': signal(bool('Mode automatique', true), broadcast('0x2E6'), 2),
  'climate.compressor': signal(bool('Compresseur'), broadcast('0x246', 'bench'), 1),
  'climate.maxCooling': signal(bool('Froid maximum'), broadcast('0x242', 'bench'), 2),
  'climate.recirculation': signal(oneOf('Recyclage', ['off', 'auto', 'on'], 'auto'), broadcast('0x242', 'bench'), 2),
  'climate.airWindscreen': signal(bool('Air vers le pare-brise'), broadcast('0x2E6'), 2),
  'climate.airFace': signal(bool('Air vers le visage', true), broadcast('0x2E6'), 2),
  'climate.airFeet': signal(bool('Air vers les pieds'), broadcast('0x2E6'), 2),
  'climate.defrostFront': signal(bool('Dégivrage pare-brise'), broadcast('0x242', 'bench'), 2),
  'climate.defrostRear': signal(bool('Dégivrage lunette'), broadcast('0x2D5', 'bench'), 2),
  'climate.residualHeat': signal(bool('Chaleur résiduelle (REST)'), broadcast('0x242', 'assumed'), 2),
  'climate.cabinTemperature': signal(num("Température de l'habitacle", { unit: '°C', min: -30, max: 80, step: 0.1, default: 15 }), broadcast('0x32E', 'bench'), 1),
  'climate.evaporatorTemperature': signal(num("Température de l'évaporateur", { unit: '°C', min: -20, max: 70, step: 0.5, default: 15 }), diagnostic('IHKA', 'STATUS_IHX_WERTE', 'documented'), 1),
  'climate.ventTemperature': signal(num("Température de l'air soufflé", { unit: '°C', min: -40, max: 100, step: 0.5, default: 15 }), diagnostic('IHKA', 'STATUS_IHX_WERTE', 'documented'), 1),
  'climate.refrigerantPressure': signal(num('Pression du gaz de climatisation', { unit: 'bar', min: 0, max: 35, step: 0.1, default: 5 }), broadcast('0x2D2'), 1),
}
