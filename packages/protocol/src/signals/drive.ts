import { bool, num, oneOf } from '../fields'
import { broadcast, dde, derived, signal } from '../source'

const wheel = (label: string) => signal(num(label, { unit: 'km/h', min: 0, max: 260, step: 0.1 }), broadcast('0x0CE'), 10)
const wheelBrake = (label: string) => signal(num(label, { unit: 'bar', min: 0, max: 250 }), broadcast('0x2B2'), 5)

export const drive = {
  'drive.speed': signal(num('Vitesse', { unit: 'km/h', min: 0, max: 260, step: 0.1 }), broadcast('0x1A0', 'bench'), 10),
  'drive.direction': signal(oneOf('Sens de marche', ['stopped', 'forward', 'backward']), broadcast('0x1A0'), 10),
  'drive.wheelFrontLeft': wheel('Roue avant gauche'),
  'drive.wheelFrontRight': wheel('Roue avant droite'),
  'drive.wheelRearLeft': wheel('Roue arrière gauche'),
  'drive.wheelRearRight': wheel('Roue arrière droite'),
  'drive.accelerationLong': signal(num('Accélération', { unit: 'm/s²', min: -12, max: 12, step: 0.05 }), broadcast('0x1A0'), 10),
  'drive.accelerationLat': signal(num('Accélération latérale', { unit: 'm/s²', min: -12, max: 12, step: 0.05 }), broadcast('0x1A0'), 10),
  'drive.yawRate': signal(num('Vitesse de lacet', { unit: '°/s', min: -80, max: 80, step: 0.1 }), broadcast('0x1A0'), 10),
  'drive.steeringAngle': signal(num('Angle du volant (positif = gauche)', { unit: '°', min: -540, max: 540 }), broadcast('0x0C4'), 5),
  'drive.acceleratorPedal': signal(num("Pédale d'accélérateur", { unit: '%', min: 0, max: 100, step: 0.5 }), broadcast('0x0AA'), 10),
  'drive.brakePressed': signal(bool('Frein appuyé'), broadcast('0x0A8'), 10),
  'drive.brakePressure': signal(num('Pression de frein', { unit: 'bar', min: 0, max: 200 }), broadcast('0x19E'), 5),
  'drive.clutchPressed': signal(bool('Embrayage appuyé'), broadcast('0x0A8'), 10),
  'drive.neutral': signal(bool('Point mort', true), dde('0x06AE'), 5),
  'drive.gear': signal(oneOf('Rapport', ['N', 'R', '1', '2', '3', '4', '5', '6']), derived('engine.rpm / drive.speed, drive.neutral, drive.reverse'), 5),
  'drive.reverse': signal(bool('Marche arrière'), broadcast('0x3B0'), 5),
  'drive.handbrake': signal(bool('Frein à main', true), broadcast('0x34F', 'bench'), 5),
  'drive.stability': signal(oneOf('Antidérapage', ['on', 'intervening', 'dtc', 'off']), broadcast('0x19E'), 5),
  'drive.displayedSpeed': signal(num('Vitesse au compteur', { unit: 'km/h', min: 0, max: 260, step: 0.1 }), broadcast('0x1B4', 'bench'), 10),
  'drive.brakePressureFrontLeft': wheelBrake('Pression de frein avant gauche'),
  'drive.brakePressureFrontRight': wheelBrake('Pression de frein avant droit'),
  'drive.brakePressureRearLeft': wheelBrake('Pression de frein arrière gauche'),
  'drive.brakePressureRearRight': wheelBrake('Pression de frein arrière droit'),
  'drive.cruiseActive': signal(bool('Régulateur actif'), broadcast('0x193'), 2),
  'drive.cruiseTarget': signal(num('Consigne du régulateur', { unit: 'km/h', min: 0, max: 250 }), dde('0x0DE2'), 2),
}
