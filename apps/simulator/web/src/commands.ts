import {
  commands,
  isCommandName,
  type AnyValue,
  type Command,
  type CommandRefusal,
  type CommandResult,
  type DeviceCommandName,
} from '@e90/protocol'
import { Pane } from 'tweakpane'
import type { Send } from './connection'
import { byId, choice, make } from './dom'
import { FieldControl } from './field-control'
import { formatLabel } from './format'

const LOG_SIZE = 100

const refusals: Record<CommandRefusal, string> = {
  unknownCommand: 'commande inconnue',
  invalidArguments: 'arguments invalides',
  moving: 'la voiture roule',
  unavailable: 'indisponible',
  offline: 'hors ligne',
}

const headUnitLabels: Record<DeviceCommandName, string> = {
  'media.play': 'Lire',
  'media.pause': 'Mettre en pause',
  'media.next': 'Morceau suivant',
  'media.previous': 'Morceau précédent',
  'media.seek': 'Avancer dans le morceau',
  'bluetooth.setEnabled': 'Activer le Bluetooth',
  'bluetooth.setVisible': 'Se rendre visible',
  'bluetooth.search': 'Chercher des appareils',
  'bluetooth.pair': 'Associer un appareil',
  'bluetooth.answerPairing': 'Répondre à l’association',
  'bluetooth.connect': 'Connecter un appareil',
  'bluetooth.disconnect': 'Déconnecter un appareil',
  'bluetooth.forget': 'Oublier un appareil',
  'projection.open': 'Afficher CarPlay ou Android Auto',
  'projection.close': 'Quitter CarPlay ou Android Auto',
  'wifi.setEnabled': 'Activer le Wi-Fi',
  'wifi.search': 'Chercher des réseaux',
  'wifi.connect': 'Se connecter à un réseau',
  'wifi.forget': 'Oublier un réseau',
  'display.setBrightness': 'Régler la luminosité',
  'display.turn': 'Allumer ou éteindre l’écran',
  'position.followRoute': 'Suivre un itinéraire',
}

const describeResult = (result: CommandResult) =>
  result.ok ? 'acceptée' : `refusée, ${refusals[result.reason]}${result.detail ? ` : ${result.detail}` : ''}`

/** Commands to send by hand. */
export function commandForms(send: Send) {
  const list = byId('commandList')
  const entries: [string, Command][] = Object.entries(commands)
  const forms = entries.map(([name, { label, args, whileMoving }]) => {
    const tab = make('button', { type: 'button', textContent: label, title: name })
    tab.dataset.command = name
    list.append(tab)

    const fields = make('div')
    const submit = make('button', { type: 'button', textContent: 'Envoyer' })
    const form = make('div', { className: 'commandForm' }, make('code', { textContent: name }), fields)
    form.append(make('div', { className: 'row' }, submit, make('span', { className: 'muted', textContent: whileMoving ? '' : 'Refusée en roulant' })))
    const argumentFields = Object.entries(args)
    const pane = argumentFields.length ? new Pane({ container: fields }) : null
    const inputs = argumentFields.map(([key, field]) => [key, new FieldControl(pane!, field, formatLabel(field))] as const)
    submit.addEventListener('click', () => {
      const values: Record<string, AnyValue> = Object.fromEntries(inputs.map(([key, input]) => [key, input.value]))
      send({ type: 'command', name, args: values })
    })
    return { name, form }
  })
  byId('commandForms').append(...forms.map(({ form }) => form))
  choice(list, 'command', selected => {
    for (const { name, form } of forms) form.hidden = name !== selected
  })(entries[0]![0])
}

/** Lists are counted, not written out: a route holds thousands of points. */
const describeValue = (value: unknown) => (Array.isArray(value) ? `[${value.length}]` : String(value))

/** What reached the car and the head unit, newest first. */
export function commandLog() {
  const log = byId('log')
  const add = (failed: boolean, title: string, detail: string, outcome: string) => {
    const time = make('time', { textContent: new Date().toLocaleTimeString('fr-FR') })
    const entry = make('li', { className: failed ? 'failed' : '' }, time, make('strong', { textContent: title }), make('code', { textContent: detail }))
    entry.append(make('span', { className: 'outcome', textContent: outcome }))
    log.prepend(entry)
    if (log.children.length > LOG_SIZE) log.lastElementChild!.remove()
  }
  return {
    command(from: 'screen' | 'panel', to: 'car' | 'headUnit', name: string, args: unknown, result: CommandResult) {
      const label = isCommandName(name) ? commands[name].label : ((headUnitLabels as Record<string, string>)[name] ?? name)
      const values = Object.entries(args ?? {}).map(([key, value]) => ` ${key}=${describeValue(value)}`)
      add(!result.ok, `${from === 'screen' ? 'Écran' : 'Banc'} → ${to === 'car' ? 'voiture' : 'poste'} : ${label}`, name + values.join(''), describeResult(result))
    },
    error(message: string) {
      add(true, 'Message refusé par le simulateur', message, '')
    },
  }
}
