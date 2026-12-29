import type { DeviceState, SignalValues } from '@e90/protocol'
import type { HeadUnitAction, SimulatorMessage } from '../../src/server/control'
import type { Send } from './connection'
import { byId, press, setText } from './dom'
import { formatNumber } from './format'
import { projectionName } from './projection'

type HeadUnitState = Extract<SimulatorMessage, { type: 'state' }>['headUnit']
type PhoneSort = 'iphone' | 'android' | 'basic' | 'none'

const describeMedia = ({ media }: DeviceState) => {
  if (!media) return 'Rien à lire'
  const missing = [!media.artist && 'sans artiste', !media.cover && 'sans pochette', !media.playing && 'en pause']
  return [media.title, media.artist, ...missing].filter(Boolean).join(', ')
}

function describePhone({ bluetooth, projection }: DeviceState) {
  if (!bluetooth) return 'Indisponible'
  if (bluetooth.pairing) return `${bluetooth.pairing.name} demande à s’associer, code ${bluetooth.pairing.code}`
  if (!bluetooth.enabled) return 'Bluetooth éteint'
  const phone = connectedPhone({ bluetooth })
  if (!phone) return 'Aucun téléphone connecté'
  return `${phone.name}, batterie ${phone.battery} %, ${projectionName({ projection }) ?? 'ni CarPlay ni Android Auto'}`
}

const connectedPhone = ({ bluetooth }: Pick<DeviceState, 'bluetooth'>) =>
  bluetooth?.devices.find(({ kind, connected }) => kind === 'phone' && connected)

/** Which of the choices the connected phone is. */
function phoneSort(state: DeviceState): PhoneSort {
  if (!connectedPhone(state)) return 'none'
  const { available } = state.projection!
  return available === null ? 'basic' : available === 'carplay' ? 'iphone' : 'android'
}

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
  const brightness = byId('brightness')
  const play = byId('musicPlay')
  const previous = byId<HTMLButtonElement>('musicPrevious')
  const next = byId<HTMLButtonElement>('musicNext')
  const stop = byId<HTMLButtonElement>('musicStop')
  const phones = [...byId('phones').querySelectorAll<HTMLButtonElement>('button')]
  const project = byId<HTMLButtonElement>('phoneProject')
  const satellites = byId('satellites')
  let state: HeadUnitState | null = null
  /** Since the key came in: this is what lights the screen, and it stays lit until the key is out. */
  let ignited = false

  const onClick = (button: HTMLElement, action: (state: HeadUnitState) => HeadUnitAction) =>
    button.addEventListener('click', () => state && send({ type: 'headUnit', action: action(state) }))
  onClick(power, ({ display }) => ({ do: 'power', on: !display?.on }))
  onClick(play, ({ media }) => ({ do: 'media', press: media?.playing ? 'pause' : 'play' }))
  onClick(previous, () => ({ do: 'media', press: 'previous' }))
  onClick(next, () => ({ do: 'media', press: 'next' }))
  onClick(stop, () => ({ do: 'media', press: 'stop' }))
  for (const button of phones) {
    const sort = button.dataset.phone as PhoneSort
    onClick(button, () => (sort === 'none' ? { do: 'phone', event: 'disconnect' } : { do: 'phone', event: 'connect', which: sort }))
  }
  onClick(project, ({ projection }) => ({ do: 'projection', open: !projection?.open }))
  onClick(byId('phoneAsk'), () => ({ do: 'phone', event: 'ask' }))
  onClick(satellites, now => ({ do: 'satellites', visible: !now.satellites }))

  return {
    update(now: HeadUnitState, signals: SignalValues) {
      state = now
      const terminal = signals['power.terminal']
      ignited = terminal === 'on' || terminal === 'cranking' || signals['engine.state'] === 'running' || (ignited && terminal !== 'off')
      const on = !!now.display?.on
      press(power, on)
      power.title = on ? 'Éteindre l’écran' : 'Allumer l’écran'
      note.classList.toggle('off', !on || !ignited)
      if (!ignited) setText(note, 'L’écran s’allume quand on met le contact. Plus bas : « Démarrer le moteur ».')
      else setText(note, on ? lit : 'Écran éteint. Appuyez sur le bouton à droite de l’écran pour le rallumer.')

      setText(byId('music'), describeMedia(now))
      setText(play, now.media?.playing ? 'Pause' : 'Lire')
      previous.disabled = next.disabled = stop.disabled = !now.media
      setText(byId('phone'), describePhone(now))
      const sort = phoneSort(now)
      for (const button of phones) press(button, button.dataset.phone === sort)
      setText(project, `Afficher ${projectionName(now) ?? 'son écran'}`)
      project.disabled = !now.projection?.available
      press(project, !!now.projection?.open)
      setText(byId('position'), describePosition(now))
      press(satellites, !now.satellites)
      setText(brightness, on ? `luminosité ${Math.round(now.display!.brightness)} %` : '')
    },
  }
}
