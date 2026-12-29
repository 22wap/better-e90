export function byId<E extends HTMLElement = HTMLElement>(id: string): E {
  return document.getElementById(id) as E
}

export function make<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  properties: Partial<HTMLElementTagNameMap[T]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[T] {
  const element = Object.assign(document.createElement(tag), properties)
  element.append(...children)
  return element
}

/** Rewriting an identical text still costs a layout, ten times a second. */
export function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text
}

export const press = (button: HTMLElement, pressed: boolean) => button.setAttribute('aria-pressed', String(pressed))

/** Buttons of which one is pressed. Returns how to select one from the code. */
export function choice(container: HTMLElement, attribute: string, onSelect: (value: string) => void) {
  const select = (value: string) => {
    for (const button of container.querySelectorAll<HTMLElement>('button')) press(button, button.dataset[attribute] === value)
    onSelect(value)
  }
  container.addEventListener('click', event => {
    const value = (event.target as HTMLElement).closest('button')?.dataset[attribute]
    if (value !== undefined) select(value)
  })
  return select
}
