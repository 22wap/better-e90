import { signalKeys, signals, type AnyValue, type Signal, type SignalKey, type SignalValues } from '@e90/protocol'
import { Pane } from 'tweakpane'
import type { Send } from './connection'
import { byId, make, setText } from './dom'
import { FieldControl } from './field-control'
import { confidences, describeSource, formatValue, searchable } from './format'

export const domainOf = (key: SignalKey) => key.slice(0, key.indexOf('.'))
export const domains = [...new Set(signalKeys.map(domainOf))]

class SignalRow {
  readonly element: HTMLTableRowElement
  readonly search: string
  forced = false
  private readonly signal: Signal
  private readonly reading = make('span', { className: 'reading' })
  private readonly cell = make('td', { className: 'value' }, this.reading)
  private readonly forceButton = make('button', { type: 'button', textContent: 'Forcer' })
  private readonly cutButton = make('button', { type: 'button', textContent: 'Couper' })
  private editor: { pane: Pane; control: FieldControl } | null = null
  private value: AnyValue | undefined
  private cut = false

  constructor(
    readonly key: SignalKey,
    private readonly send: Send,
    onCut: (key: SignalKey) => void,
  ) {
    this.signal = signals[key]
    const { label, source } = this.signal
    const origin = describeSource(source)
    const confidence = 'confidence' in source ? confidences[source.confidence] : null
    this.search = searchable(`${label} ${key} ${origin} ${confidence?.label ?? ''}`)
    this.element = make(
      'tr',
      {},
      make('td', { textContent: label, title: `${label}\n${key}` }),
      make('td', { className: 'key', textContent: key, title: key }),
      this.cell,
      make('td', { className: 'source', textContent: origin, title: origin }),
      make('td', { className: 'confidence', textContent: confidence?.label ?? '', title: confidence?.meaning ?? '' }),
      make('td', { className: 'actions' }, this.forceButton, this.cutButton),
    )
    if ('confidence' in source) this.element.dataset.confidence = source.confidence
    this.forceButton.addEventListener('click', () => send(this.forced ? { type: 'release', key } : { type: 'force', key, value: this.value! }))
    this.cutButton.addEventListener('click', () => onCut(key))
    this.forceButton.disabled = true
  }

  update(value: AnyValue, forced: boolean, cut: boolean) {
    if (forced !== this.forced) this.setForced(forced)
    if (cut !== this.cut) {
      this.cut = cut
      this.element.classList.toggle('cut', cut)
      this.cutButton.textContent = cut ? 'Rétablir' : 'Couper'
    }
    this.editor?.control.follow(value)
    if (value === this.value) return
    if (this.value === undefined) this.forceButton.disabled = false
    this.value = value
    const text = formatValue(this.signal, value)
    setText(this.reading, text)
    this.reading.classList.toggle('muted', value === false)
    if (this.signal.kind === 'texts' || this.signal.kind === 'numbers') this.reading.title = text
  }

  private setForced(forced: boolean) {
    this.forced = forced
    this.element.classList.toggle('forced', forced)
    this.forceButton.textContent = forced ? 'Rendre' : 'Forcer'
    this.reading.hidden = forced
    if (forced) {
      const container = this.cell.appendChild(make('div'))
      const pane = new Pane({ container })
      const control = new FieldControl(pane, this.signal, undefined, value => this.send({ type: 'force', key: this.key, value }))
      this.editor = { pane, control }
    } else {
      this.editor?.pane.dispose()
      this.editor = null
      this.cell.replaceChildren(this.reading)
    }
  }
}

/** Every signal of the protocol, live. */
export function signalTable(send: Send, onCut: (key: SignalKey) => void) {
  const filter = byId<HTMLInputElement>('filter')
  const domainChoice = byId<HTMLSelectElement>('domain')
  const onlyForced = byId<HTMLInputElement>('onlyForced')
  const releaseAll = byId('releaseAll')
  const table = byId('signals')

  const groups = domains.map(domain => {
    const heading = make('th', { textContent: domain, colSpan: 6, scope: 'rowgroup' })
    const option = make('option', { value: domain, textContent: domain })
    const rows = signalKeys.filter(key => domainOf(key) === domain).map(key => new SignalRow(key, send, onCut))
    const body = make('tbody', {}, make('tr', {}, heading), ...rows.map(row => row.element))
    return { domain, heading, option, rows, body }
  })
  const rows = groups.flatMap(group => group.rows)
  domainChoice.append(make('option', { value: '', textContent: 'Tous les domaines' }), ...groups.map(group => group.option))
  table.append(...groups.map(group => group.body))

  const applyFilter = () => {
    const words = searchable(filter.value).split(/\s+/).filter(Boolean)
    let visible = 0
    for (const { domain, rows, body } of groups) {
      const inDomain = !domainChoice.value || domainChoice.value === domain
      let any = false
      for (const row of rows) {
        const show = inDomain && (!onlyForced.checked || row.forced) && words.every(word => row.search.includes(word))
        row.element.hidden = !show
        if (show) visible++
        any ||= show
      }
      body.hidden = !any
    }
    setText(byId('count'), visible === rows.length ? `${visible}` : `${visible} sur ${rows.length}`)
  }
  for (const control of [filter, domainChoice, onlyForced]) control.addEventListener('input', applyFilter)
  releaseAll.addEventListener('click', () => send({ type: 'release' }))
  applyFilter()

  let forcedBefore = ''
  return {
    describe(labels: ReadonlyMap<string, string>) {
      for (const { domain, heading, option } of groups) {
        const label = labels.get(domain) ?? domain
        heading.textContent = label
        option.textContent = label
      }
    },
    update(values: SignalValues, forcedKeys: readonly SignalKey[], cutKeys: readonly SignalKey[]) {
      const forced = new Set(forcedKeys)
      const cut = new Set(cutKeys)
      for (const row of rows) row.update(values[row.key], forced.has(row.key), cut.has(row.key))
      const now = forcedKeys.join()
      if (now === forcedBefore) return
      forcedBefore = now
      releaseAll.hidden = !forced.size
      setText(releaseAll, `Tout rendre (${forced.size})`)
      if (onlyForced.checked) applyFilter()
    },
  }
}
