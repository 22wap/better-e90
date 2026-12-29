import type { DeviceState } from '@e90/protocol'
import type { Send } from './connection'
import { byId, make, setText } from './dom'

const imitations = {
  carplay: { name: 'CarPlay', apps: ['Téléphone', 'Musique', 'Plans', 'Messages', 'À l’écoute', 'Podcasts', 'Calendrier', 'Réglages'] },
  androidAuto: { name: 'Android Auto', apps: ['Maps', 'Téléphone', 'Messages', 'YouTube Music', 'Waze', 'Agenda', 'Actualités', 'Paramètres'] },
}

export const projectionName = ({ projection }: Pick<DeviceState, 'projection'>) =>
  projection?.available ? imitations[projection.available].name : null

/** Stands for the phone's own screen, which another app of the head unit lays over ours. */
export function projection(send: Send) {
  const layer = byId('projection')
  const apps = byId('projectionApps')
  let shown: keyof typeof imitations | null = null
  byId('projectionClose').addEventListener('click', () => send({ type: 'headUnit', action: { do: 'projection', open: false } }))

  return {
    update({ projection, display }: Pick<DeviceState, 'projection' | 'display'>) {
      const kind = projection?.open && display?.on ? projection.available : null
      if (kind === shown) return
      shown = kind
      layer.hidden = !kind
      if (!kind) return
      const { name, apps: names } = imitations[kind]
      layer.dataset.kind = kind
      setText(byId('projectionName'), name)
      apps.replaceChildren(...names.map(app => make('li', {}, make('span', { textContent: app[0]!, ariaHidden: 'true' }), app)))
    },
  }
}
