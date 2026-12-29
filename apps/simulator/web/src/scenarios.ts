import type { Send } from './connection'
import { byId, make, setText } from './dom'
import { formatDuration } from './format'

type ScenarioDescription = { name: string; label: string; description: string; duration: number }
type Playing = { name: string; elapsed: number; duration: number } | null

export function scenarios(send: Send) {
  const container = byId('scenarios')
  const banner = byId('playing')
  const bannerLabel = banner.querySelector('span')!
  const bannerTime = banner.querySelector('time')!
  const bannerProgress = banner.querySelector('progress')!
  banner.querySelector('button')!.addEventListener('click', () => send({ type: 'stop' }))
  let labels = new Map<string, string>()
  let cards = new Map<string, HTMLElement>()
  let shown: string | null = null

  return {
    describe(list: ScenarioDescription[]) {
      shown = null
      labels = new Map(list.map(({ name, label }) => [name, label]))
      cards = new Map(
        list.map(({ name, label, description, duration }) => {
          const play = make('button', { type: 'button', textContent: 'Jouer' })
          play.addEventListener('click', () => send({ type: 'play', scenario: name }))
          const text = make('div', {}, make('strong', { textContent: label }), make('p', { textContent: description }))
          return [name, make('article', { className: 'scenario' }, text, make('span', { textContent: formatDuration(duration) }), play)]
        }),
      )
      container.replaceChildren(...cards.values())
      if (!list.length) container.append(make('p', { className: 'muted', textContent: 'Aucun fichier dans apps/simulator/scenarios.' }))
    },
    update(playing: Playing) {
      const name = playing?.name ?? null
      if (name !== shown) {
        shown = name
        banner.hidden = !playing
        setText(bannerLabel, labels.get(name ?? '') ?? '')
        for (const [key, card] of cards) {
          card.classList.toggle('playing', key === name)
          card.querySelector('button')!.textContent = key === name ? 'Rejouer' : 'Jouer'
        }
      }
      if (!playing) return
      setText(bannerTime, `${formatDuration(playing.elapsed)} / ${formatDuration(playing.duration)}`)
      bannerProgress.max = playing.duration
      bannerProgress.value = playing.elapsed
    },
  }
}
