import { bool, oneOf } from '../fields'
import { box, broadcast, signal } from '../source'

const consoleButton = (label: string) => signal(bool(label), box, 20)

export const controls = {
  'controls.wheelButton': signal(oneOf('Bouton du volant appuyé', ['none', 'volumeUp', 'volumeDown', 'next', 'previous', 'phone', 'voice']), broadcast('0x1D6'), 10),
  'controls.console1': consoleButton('Console, bouton 1'),
  'controls.console2': consoleButton('Console, bouton 2'),
  'controls.console3': consoleButton('Console, bouton 3'),
  'controls.console4': consoleButton('Console, bouton 4'),
  'controls.console5': consoleButton('Console, bouton 5 (stop-start d’origine)'),
  'controls.console6': consoleButton('Console, bouton 6'),
}
