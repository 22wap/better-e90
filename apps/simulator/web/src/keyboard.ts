import type { Send } from './connection'
import { byId, press, setText } from './dom'
import { usesKeyboard } from './field-control'

const TICK_SECONDS = 0.05

/** `rate` per second while held: a short press gives a small movement. The steering wheel counts positive to the left. */
const axes = [
  { path: 'drive.throttle', more: 'ArrowUp', less: '', rate: 120, limit: 100 },
  { path: 'drive.brake', more: 'ArrowDown', less: '', rate: 200, limit: 100 },
  { path: 'drive.steering', more: 'ArrowLeft', less: 'ArrowRight', rate: 120, limit: 180 },
].map(axis => ({ ...axis, value: 0 }))
const arrows = new Set(axes.flatMap(({ more, less }) => [more, less]).filter(Boolean))

export function keyboardDriving(send: Send) {
  const toggle = byId<HTMLButtonElement>('keyboard')
  const hint = byId('keyboardHint')
  const initialHint = hint.textContent
  const held = new Set<string>()
  let enabled = false
  let timer = 0

  const tick = () => {
    for (const axis of axes) {
      const direction = Number(held.has(axis.more)) - Number(held.has(axis.less))
      const value = direction && Math.max(-axis.limit, Math.min(axis.limit, axis.value + direction * axis.rate * TICK_SECONDS))
      if (value === axis.value) continue
      axis.value = value
      send({ type: 'input', path: axis.path, value })
    }
    if (held.size) return
    clearInterval(timer)
    timer = 0
  }
  const releaseAll = () => {
    held.clear()
    tick()
  }
  const showHint = () =>
    setText(hint, enabled && usesKeyboard(document.activeElement) ? 'Un champ a le clavier : Échap pour conduire' : initialHint)

  toggle.addEventListener('click', () => {
    enabled = !enabled
    press(toggle, enabled)
    if (!enabled) releaseAll()
    showHint()
  })
  document.addEventListener('focusin', showHint)
  document.addEventListener('focusout', () => queueMicrotask(showHint))

  window.addEventListener('keydown', event => {
    if (!enabled) return
    if (usesKeyboard(document.activeElement)) {
      if (event.key === 'Escape') (document.activeElement as HTMLElement).blur()
      return
    }
    if (!arrows.has(event.key) || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    if (event.repeat) return
    held.add(event.key)
    tick()
    timer ||= window.setInterval(tick, TICK_SECONDS * 1000)
  })
  window.addEventListener('keyup', event => {
    if (held.delete(event.key)) tick()
  })
  window.addEventListener('blur', () => {
    releaseAll()
    // Touching the screen under test gives it the keyboard: take it back, or driving would stop at every touch.
    setTimeout(() => {
      if (enabled && document.activeElement instanceof HTMLIFrameElement) window.focus()
    })
  })

  return {
    describe(paths: ReadonlySet<string>) {
      toggle.disabled = !axes.every(({ path }) => paths.has(path))
    },
  }
}
