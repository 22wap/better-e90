import type { AnyValue, FieldMap } from '@e90/protocol'
import { Pane } from 'tweakpane'
import type { Send } from './connection'
import { byId, choice, make } from './dom'
import { FieldControl } from './field-control'
import { formatLabel } from './format'

type SystemDescription = { name: string; label: string; inputs: FieldMap }

const ALL = ''

/** What the driver, the weather and the failures do, as described by the simulator. */
export function controls(send: Send) {
  const tabs = byId('systemTabs')
  const container = byId('systems')
  const byPath = new Map<string, FieldControl>()
  let panes: Pane[] = []
  let selected = ALL

  const select = choice(tabs, 'system', name => {
    selected = name
    for (const section of container.children as HTMLCollectionOf<HTMLElement>) section.hidden = name !== ALL && section.dataset.system !== name
    container.scrollTop = 0
  })

  return {
    describe(systems: SystemDescription[]) {
      for (const pane of panes) pane.dispose()
      byPath.clear()
      const shown = systems.filter(({ inputs }) => Object.keys(inputs).length)
      const sections = shown.map(({ name, label, inputs }) => {
        const section = make('section', {}, make('h3', { textContent: label }))
        section.dataset.system = name
        const pane = new Pane({ container: section.appendChild(make('div')) })
        for (const [key, field] of Object.entries(inputs)) {
          const path = `${name}.${key}`
          byPath.set(path, new FieldControl(pane, field, formatLabel(field), value => send({ type: 'input', path, value })))
        }
        return { section, pane }
      })
      panes = sections.map(({ pane }) => pane)
      container.replaceChildren(...sections.map(({ section }) => section))
      tabs.replaceChildren(
        ...[{ name: ALL, label: 'Tout' }, ...shown].map(({ name, label }) => {
          const tab = make('button', { type: 'button', textContent: label })
          tab.dataset.system = name
          return tab
        }),
      )
      select(shown.some(({ name }) => name === selected) ? selected : ALL)
    },
    update(inputs: Record<string, AnyValue>) {
      for (const [path, control] of byPath) control.follow(inputs[path]!)
    },
  }
}
