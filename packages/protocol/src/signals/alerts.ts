import { bool, num, numbers, oneOf, texts } from '../fields'
import { broadcast, diagnostic, signal } from '../source'

export const alerts = {
  /** Check-control numbers, e.g. 275 = fuel reserve. Labels live in the protocol: see `checkControl`. */
  'alerts.checkControl': signal(numbers('Alertes du compteur'), broadcast('0x336', 'bench'), 1),
  'alerts.faultCodes': signal(texts('Codes défaut'), diagnostic('all', 'FS_LESEN', 'documented'), 0.1),
  'alerts.tyrePressure': signal(bool('Alerte pression des pneus'), broadcast('0x31D'), 1),
  'alerts.seatbelt': signal(bool('Rappel de ceinture'), broadcast('0x581'), 2),
  'alerts.serviceOilDistance': signal(num('Prochaine vidange', { unit: 'km', min: -20000, max: 30000, default: 12400 }), diagnostic('KOMBI', 'STATUS_BETRIEBSDATEN_LESEN 0xB1', 'documented'), 0.1),
  'alerts.serviceBrakeFrontDistance': signal(num('Plaquettes avant', { unit: 'km', min: -20000, max: 100000, default: 31000 }), diagnostic('KOMBI', 'STATUS_BETRIEBSDATEN_LESEN 0xB2', 'documented'), 0.1),
  'alerts.serviceBrakeRearDistance': signal(num('Plaquettes arrière', { unit: 'km', min: -20000, max: 100000, default: 44000 }), diagnostic('KOMBI', 'STATUS_BETRIEBSDATEN_LESEN 0xB5', 'documented'), 0.1),
  'alerts.coolantLow': signal(bool('Niveau de liquide de refroidissement bas'), diagnostic('JBE', 'STATUS_DIGITAL_INPUTS 0x07', 'documented'), 0.5),
  'alerts.washerFluidLow': signal(bool('Lave-glace bas'), diagnostic('JBE', 'STATUS_DIGITAL_INPUTS 0x08', 'documented'), 0.5),
  'alerts.brakeFluidLow': signal(bool('Liquide de frein bas'), diagnostic('DSC', 'STATUS_SCHALTER', 'documented'), 0.5),
  'alerts.oilPressureLow': signal(bool("Pression d'huile basse"), diagnostic('DDE', 'STATUS_DIGITAL S_ODS', 'documented'), 1),
  'alerts.brakePadSensor': signal(oneOf("Témoin d'usure des plaquettes", ['ok', 'first', 'worn']), diagnostic('DSC', 'STATUS_CBS_SENSOR_BBV', 'documented'), 0.1),
}
