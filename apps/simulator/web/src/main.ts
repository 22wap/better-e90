import { commandForms, commandLog } from './commands'
import { connect, type Send } from './connection'
import { controls } from './controls'
import { byId, choice, press, setText } from './dom'
import { formatNumber } from './format'
import { headUnit } from './head-unit'
import { keyboardDriving } from './keyboard'
import { linkFaults } from './link'
import { quickActions } from './quick-actions'
import { scenarios } from './scenarios'
import { signalTable } from './signals'
import { stage } from './stage'

const parameters = new URLSearchParams(location.search)
const controlAddress = new URL(parameters.get('control') ?? `ws://${location.hostname}:4100/control`)
const screenAddress = new URL(parameters.get('screen') ?? `http://${location.hostname}:5174/`)
for (const name of ['car', 'device'])
  if (!screenAddress.searchParams.has(name)) screenAddress.searchParams.set(name, new URL(`/${name}`, controlAddress).href)

// The panels are built before the connection they talk through exists.
const send: Send = message => sendNow(message)

stage(screenAddress)
const quick = quickActions(send)
const unit = headUnit(send)
const inputs = controls(send)
const link = linkFaults(send)
const table = signalTable(send, link.toggle)
const scenarioList = scenarios(send)
const keyboard = keyboardDriving(send)
const log = commandLog()
commandForms(send)

const dockTabs = byId('dockTabs')
choice(dockTabs, 'tab', selected => {
  for (const name of ['scenarios', 'details', 'commands', 'link']) byId(name).hidden = name !== selected
})('scenarios')

const paceButtons = [...byId('pace').querySelectorAll('button')]
for (const button of paceButtons) button.addEventListener('click', () => send({ type: 'pace', factor: Number(button.dataset.factor) }))
byId('reset').addEventListener('click', () => {
  quick.cancel()
  send({ type: 'reset' })
})

const clock = byId('clock')
const screens = byId('screens')
const connection = byId('connection')

const sendNow = connect(
  controlAddress,
  {
    describe({ systems, scenarios }) {
      const labels = new Map(systems.map(({ name, label }) => [name, label]))
      inputs.describe(systems)
      table.describe(labels)
      link.describe(labels)
      scenarioList.describe(scenarios)
      keyboard.describe(new Set(systems.flatMap(({ name, inputs }) => Object.keys(inputs).map(key => `${name}.${key}`))))
    },
    state({ time, pace, signals, inputs: values, forced, faults, scenario, screens: count, headUnit: unitState }) {
      quick.update({ signals, inputs: values, pace, scenario: scenario?.name ?? null })
      inputs.update(values)
      link.update(faults)
      table.update(signals, forced, faults.missing)
      scenarioList.update(scenario)
      const tenths = Math.floor(time * 10)
      setText(clock, `${Math.floor(tenths / 600)}:${formatNumber((tenths % 600) / 10, 0.1).padStart(4, '0')}`)
      for (const button of paceButtons) press(button, Number(button.dataset.factor) === pace)
      setText(screens, faults.offline ? 'Boîtier hors ligne' : `${count} écran${count > 1 ? 's' : ''} connecté${count > 1 ? 's' : ''}`)
      screens.classList.toggle('faked', faults.offline)
      dockTabs.querySelector('[data-tab=link]')!.classList.toggle('faked', faults.offline || !!faults.latencyMs || !!faults.missing.length)
      unit.update(unitState, signals['power.awake'])
    },
    command({ from, to, name, args, result }) {
      log.command(from, to, name, args, result)
    },
    error({ message }) {
      log.error(message)
    },
  },
  connected => {
    setText(connection, connected ? 'Simulateur connecté' : 'Simulateur injoignable')
    connection.title = connected ? controlAddress.href : `Nouvel essai chaque seconde sur ${controlAddress.href}`
    connection.className = connected ? 'ok' : 'failed'
    if (!connected) setText(screens, '')
    for (const panel of document.querySelectorAll('.live')) panel.toggleAttribute('inert', !connected)
  },
)
