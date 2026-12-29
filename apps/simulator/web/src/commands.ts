import { commands, isCommandName, type AnyValue, type Command, type CommandRefusal, type CommandResult } from '@e90/protocol'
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

/** What reached the car, newest first. */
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
    command(from: 'screen' | 'panel', name: string, args: unknown, result: CommandResult) {
      const label = isCommandName(name) ? commands[name].label : name
      const values = Object.entries(args ?? {}).map(([key, value]) => ` ${key}=${value}`)
      add(!result.ok, `${from === 'screen' ? 'Écran' : 'Panneau'} : ${label}`, name + values.join(''), describeResult(result))
    },
    error(message: string) {
      add(true, 'Message refusé par le simulateur', message, '')
    },
  }
}
