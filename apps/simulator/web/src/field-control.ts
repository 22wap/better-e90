import { fieldError, type AnyValue, type Field } from '@e90/protocol'
import type { Pane } from 'tweakpane'
import { Echo } from './echo'
import { optionLabel } from './options'

/** What Tweakpane can edit. Lists are edited as text, separated by commas. */
type Editable = number | boolean | string

const toEditable = (value: AnyValue): Editable => (Array.isArray(value) ? value.join(', ') : (value as Editable))

function fromEditable(field: Field, value: Editable): AnyValue {
  if (field.kind !== 'numbers' && field.kind !== 'texts') return value
  const items = String(value)
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
  return field.kind === 'numbers' ? items.map(Number) : items
}

const sameValue = (a: AnyValue, b: AnyValue) => a === b || (Array.isArray(a) && String(a) === String(b))

let pressed: Node | null = null
window.addEventListener('pointerdown', event => (pressed = event.target as Node), true)
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (pressed = null), true)

/** True for the elements that need the keyboard themselves. */
export const usesKeyboard = (element: Element | null) =>
  !!element?.matches('input:not([type="checkbox"]), select, textarea, [class*="tp-sldv_t"]')

/** One row of a Tweakpane pane, with the right widget for a protocol field. */
export class FieldControl {
  private readonly model: { value: Editable }
  private readonly binding
  private readonly echo = new Echo<AnyValue>(sameValue)
  private current: AnyValue
  private applying = false

  constructor(
    pane: Pane,
    field: Field,
    label: string | undefined,
    onEdit?: (value: AnyValue) => void,
  ) {
    this.current = field.default
    this.model = { value: toEditable(field.default) }
    this.binding = pane.addBinding(this.model, 'value', {
      label,
      ...(field.kind === 'number' && { min: field.min, max: field.max, step: field.step }),
      ...(field.kind === 'enum' && { options: field.options.map(option => ({ text: optionLabel(option), value: option })) }),
    })
    this.binding.on('change', event => {
      if (this.applying) return
      const value = fromEditable(field, event.value as Editable)
      if (fieldError(field, value)) return this.apply(this.current)
      this.current = value
      this.echo.send(value)
      onEdit?.(value)
    })
    this.binding.element.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.target.blur()
    })
  }

  get value() {
    return this.current
  }

  /** Follows the simulator, unless the user is holding the control. */
  follow(value: AnyValue) {
    if (!this.echo.accepts(value) || sameValue(value, this.current) || this.busy) return
    this.current = value
    this.apply(value)
  }

  private get busy() {
    const { element } = this.binding
    const { activeElement } = document
    return element.contains(pressed) || (activeElement instanceof HTMLInputElement && activeElement.type !== 'checkbox' && element.contains(activeElement))
  }

  private apply(value: AnyValue) {
    this.applying = true
    this.model.value = toEditable(value)
    this.binding.refresh()
    this.applying = false
  }
}
