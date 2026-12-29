import { bool, oneOf } from '@e90/protocol'
import { defineSystem } from '../system'

const consoleButtons = ['console1', 'console2', 'console3', 'console4', 'console5', 'console6'] as const

export const controls = defineSystem({
  name: 'controls',
  label: 'Boutons',
  inputs: {
    wheelButton: oneOf('Bouton du volant', ['none', 'volumeUp', 'volumeDown', 'next', 'previous', 'phone', 'voice']),
    console1: bool('Console, bouton 1'),
    console2: bool('Console, bouton 2'),
    console3: bool('Console, bouton 3'),
    console4: bool('Console, bouton 4'),
    console5: bool('Console, bouton 5 (stop-start d’origine)'),
    console6: bool('Console, bouton 6'),
  },
  create: () => ({
    step({ set, inputs }) {
      set('controls.wheelButton', inputs.wheelButton)
      for (const button of consoleButtons) set(`controls.${button}`, inputs[button])
    },
  }),
})
