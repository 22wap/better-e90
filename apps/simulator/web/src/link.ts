import { bool, num, signalKeys, signals, type SignalKey } from '@e90/protocol'
import { Pane } from 'tweakpane'
import type { LinkFaults } from '../../src/server/feed'
import type { Send } from './connection'
import { byId, make } from './dom'
import { Echo } from './echo'
import { FieldControl } from './field-control'
import { domainOf, domains } from './signals'

const sameFaults = (a: LinkFaults, b: LinkFaults) =>
  a.offline === b.offline && a.latencyMs === b.latencyMs && a.missing.join() === b.missing.join()

/** What goes wrong between the car and the screen. */
export function linkFaults(send: Send) {
  const choice = byId<HTMLSelectElement>('cutChoice')
  const restoreAll = byId('restoreAll')
  const list = byId('cut')
  const echo = new Echo(sameFaults)
  let faults: LinkFaults = { offline: false, latencyMs: 0, missing: [] }

  const pane = new Pane({ container: byId('linkControls') })
  const offline = new FieldControl(pane, bool('Boîtier hors ligne'), 'Boîtier hors ligne', value => change({ offline: value as boolean }))
  const latencyField = num('Retard', { unit: 'ms', min: 0, max: 3000, step: 10 })
  const latency = new FieldControl(pane, latencyField, 'Retard vers l’écran (ms)', value => change({ latencyMs: value as number }))

  const groups = domains.map(domain => {
    const options = signalKeys
      .filter(key => domainOf(key) === domain)
      .map(key => make('option', { value: key, textContent: signals[key].label }))
    return make('optgroup', { label: domain }, ...options)
  })
  choice.append(make('option', { value: '', textContent: 'Couper un signal…' }), ...groups)

  const renderCut = () => {
    restoreAll.hidden = !faults.missing.length
    list.replaceChildren(
      ...faults.missing.map(key => {
        const restore = make('button', { type: 'button', textContent: 'Rétablir' })
        restore.addEventListener('click', () => toggle(key))
        return make('li', { title: key }, signals[key].label, restore)
      }),
    )
  }

  /** The simulator takes the faults as a whole: keep our own copy so that two quick changes add up. */
  function change(part: Partial<LinkFaults>) {
    faults = { ...faults, ...part }
    echo.send(faults)
    send({ type: 'link', faults })
    if (part.missing) renderCut()
  }

  function toggle(key: SignalKey) {
    const { missing } = faults
    change({ missing: missing.includes(key) ? missing.filter(other => other !== key) : [...missing, key] })
  }

  choice.addEventListener('change', () => {
    const key = choice.value as SignalKey
    choice.value = ''
    if (!faults.missing.includes(key)) toggle(key)
  })
  restoreAll.addEventListener('click', () => change({ missing: [] }))

  return {
    toggle,
    describe(labels: ReadonlyMap<string, string>) {
      groups.forEach((group, index) => (group.label = labels.get(domains[index]!) ?? domains[index]!))
    },
    update(remote: LinkFaults) {
      offline.follow(remote.offline)
      latency.follow(remote.latencyMs)
      if (!echo.accepts(remote)) return
      const cutChanged = remote.missing.join() !== faults.missing.join()
      faults = remote
      if (cutChanged) renderCut()
    },
  }
}
