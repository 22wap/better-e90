import type { DeviceState } from '@e90/protocol'
import type { HeadUnitAction, SimulatorMessage } from '../../src/server/control'
import type { Send } from './connection'
import { byId, press, setText } from './dom'
import { formatNumber } from './format'

type HeadUnitState = Extract<SimulatorMessage, { type: 'state' }>['headUnit']

const describeMedia = ({ media }: DeviceState) => {
  if (!media) return 'Rien à lire'
  const title = media.artist ? `${media.title}, ${media.artist}` : media.title
  return `${title} (${media.source.name})${media.playing ? '' : ', en pause'}`
}

function describePhone({ bluetooth }: DeviceState) {
  if (!bluetooth) return 'Indisponible'
  if (bluetooth.pairing) return `${bluetooth.pairing.name} demande à s’associer, code ${bluetooth.pairing.code}`
  if (!bluetooth.enabled) return 'Bluetooth éteint'
  const phone = connectedPhone({ bluetooth })
  return phone ? `${phone.name} connecté${phone.battery === null ? '' : `, batterie ${phone.battery} %`}` : 'Aucun téléphone connecté'
}

const connectedPhone = ({ bluetooth }: Pick<DeviceState, 'bluetooth'>) =>
  bluetooth?.devices.find(({ kind, connected }) => kind === 'phone' && connected)

function describePosition({ position, followingRoute }: HeadUnitState) {
  if (!position) return 'Position inconnue'
  const { latitude, longitude, speed, source } = position
  return [
    `${formatNumber(latitude, 0.0001)} ; ${formatNumber(longitude, 0.0001)}`,
    `${formatNumber(speed * 3.6, 1)} km/h`,
    followingRoute ? 'suit un itinéraire' : 'sans itinéraire',
    ...(source === 'estimated' ? ['estimée'] : []),
  ].join(', ')
}

/** The simulated Android head unit: its power button on the bezel, music, phone, position. */
export function headUnit(send: Send) {
  const power = byId('screenPower')
  const note = byId('screenNote')
  const lit = note.textContent
  const play = byId('musicPlay')
  const next = byId<HTMLButtonElement>('musicNext')
  const stop = byId<HTMLButtonElement>('musicStop')
  const connect = byId('phoneConnect')
  const satellites = byId('satellites')
  let state: HeadUnitState | null = null

  const onClick = (button: HTMLElement, action: (state: HeadUnitState) => HeadUnitAction) =>
    button.addEventListener('click', () => state && send({ type: 'headUnit', action: action(state) }))
  onClick(power, ({ display }) => ({ do: 'power', on: !display?.on }))
  onClick(play, ({ media }) => ({ do: 'media', press: media?.playing ? 'pause' : 'play' }))
  onClick(next, () => ({ do: 'media', press: 'next' }))
  onClick(stop, () => ({ do: 'media', press: 'stop' }))
  onClick(connect, now => ({ do: 'phone', event: connectedPhone(now) ? 'disconnect' : 'connect' }))
  onClick(byId('phoneAsk'), () => ({ do: 'phone', event: 'ask' }))
  onClick(satellites, now => ({ do: 'satellites', visible: !now.satellites }))

  return {
    update(now: HeadUnitState, carAwake: boolean) {
      state = now
      const on = !!now.display?.on
      press(power, on)
      power.title = on ? 'Éteindre l’écran' : 'Allumer l’écran'
      note.classList.toggle('off', !on)
      if (on) setText(note, lit)
      else if (carAwake) setText(note, 'Écran éteint. Appuyez sur le bouton à droite de l’écran pour le rallumer.')
      else setText(note, 'Écran éteint : la voiture dort. Appuyez sur le bouton à droite ou réveillez la voiture.')

      setText(byId('music'), describeMedia(now))
      setText(play, now.media?.playing ? 'Pause' : 'Lire')
      next.disabled = stop.disabled = !now.media
      setText(byId('phone'), describePhone(now))
      setText(connect, connectedPhone(now) ? 'Déconnecter' : 'Connecter')
      setText(byId('position'), describePosition(now))
      press(satellites, !now.satellites)
      setText(byId('brightness'), now.display ? `${Math.round(now.display.brightness)} %` : 'Indisponible')
    },
  }
}
