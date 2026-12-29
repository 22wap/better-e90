import { bool, num, oneOf } from '../fields'
import { broadcast, diagnostic, signal, type Confidence } from '../source'

const door = (label: string, frame: string, confidence: Confidence) => signal(bool(label), broadcast(frame, confidence), 5)
const windowOpening = (label: string, frame: string, confidence: Confidence) =>
  signal(num(label, { unit: '%', min: 0, max: 100 }), broadcast(frame, confidence), 5)

/** Left-hand drive: the driver sits front left. */
export const body = {
  'body.doorFrontLeft': door('Porte conducteur ouverte', '0x0EA', 'bench'),
  'body.doorFrontRight': door('Porte passager ouverte', '0x0E2', 'bench'),
  'body.doorRearLeft': door('Porte arrière gauche ouverte', '0x0EE', 'bench'),
  'body.doorRearRight': door('Porte arrière droite ouverte', '0x0E6', 'bench'),
  'body.boot': door('Coffre ouvert', '0x0F2', 'documented'),
  'body.bonnet': door('Capot ouvert', '0x2FC', 'documented'),
  'body.windowFrontLeft': windowOpening('Vitre conducteur', '0x3B6', 'bench'),
  'body.windowFrontRight': windowOpening('Vitre passager', '0x3B8', 'bench'),
  'body.windowRearLeft': windowOpening('Vitre arrière gauche', '0x3B7', 'bench'),
  'body.windowRearRight': windowOpening('Vitre arrière droite', '0x3B9', 'documented'),
  'body.lock': signal(oneOf('Verrouillage', ['unlocked', 'driverOnly', 'locked', 'secured'], 'locked'), broadcast('0x2A0', 'bench'), 5),
  'body.remoteButton': signal(oneOf('Télécommande', ['none', 'unlock', 'lock', 'boot']), broadcast('0x23A'), 10),
  'body.alarm': signal(oneOf('Alarme', ['off', 'armed', 'triggered']), broadcast('0x2B4'), 2),
  'body.mirrorsFolded': signal(bool('Rétroviseurs rabattus'), diagnostic('FRM', 'STATUS_TUER', 'documented'), 1),
  'body.beltDriver': signal(bool('Ceinture conducteur attachée'), broadcast('0x2FA', 'bench'), 2),
  'body.beltPassenger': signal(bool('Ceinture passager attachée'), broadcast('0x2FA', 'bench'), 2),
  'body.passengerSeated': signal(bool('Passager assis'), broadcast('0x2FA'), 2),
  'body.keyBattery': signal(oneOf('Pile de la clé', ['good', 'low', 'empty']), diagnostic('CAS', 'STATUS_SCHLUESSEL_BATTERIEZUSTAND', 'documented'), 0.1),
}
