/**
 * The trial of the head unit, without a computer: opening the screen with `?essai` plays a recorded trip, touches the pages, and
 * ends on what was measured. About two minutes, in which nobody touches the glass. The driver's settings are left alone.
 *
 * It sees what the page can see: the refreshes it was ready for. A picture lost after that, between Android and the glass, is not told.
 */
import { watchPace, type Pace } from '../pace'
import address from './recording.json?url'
import type { Recording } from './recording'
import { showResults, type Outcome } from './results'
import { playWorld } from './world'

const CHANGE_MS = 1500
const SETTLE_MS = 1500

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const nextPicture = () => new Promise<number>(resolve => requestAnimationFrame(() => setTimeout(() => resolve(performance.now()))))
async function until(selector: string) {
  while (!document.querySelector(selector)) await nextPicture()
  return performance.now()
}
const heap = () => {
  const { memory } = performance as Performance & { memory?: { usedJSHeapSize: number } }
  return memory ? memory.usedJSHeapSize / 1e6 : null
}

const recording = (await (await fetch(address)).json()) as Recording
const world = playWorld(recording, {
  work: recording.destination,
  tripProposal: 'off',
  startAnimation: true,
  buttons: { console1: { do: 'home' }, console2: { do: 'plan' }, console6: { do: 'goTo', place: 'work' } },
})
world.park()

async function run(): Promise<Outcome> {
  const mounted = await until('.cockpit')
  const revealed = await until('.cockpit.revealed')
  await wait(4000)

  const watched = watchPace()
  const phases: Outcome['phases'] = []
  async function measure(name: string, ms: number, change?: () => Promise<number | void>) {
    watched.begin(name)
    const [answer] = await Promise.all([change?.(), wait(ms)])
    const pace: Pace = await watched.end(name)
    phases.push({ name, pace: { ...pace, answer: answer ?? null } })
  }
  /** Asked by the page and not by a finger: the time the glass takes is not in it. */
  const touch = (selector: string) => async () => {
    const from = performance.now()
    document.querySelector<HTMLElement>(selector)!.click()
    return (await nextPicture()) - from
  }
  const place = (rank: number) => touch(`.places button:nth-of-type(${rank})`)

  const start = heap()
  await measure('Garée', 6000)
  await measure('Ouvrir la musique', CHANGE_MS, place(2))
  await wait(SETTLE_MS)
  await measure('Ouvrir les données', CHANGE_MS, place(3))
  await wait(SETTLE_MS)
  await measure('Ouvrir les réglages', CHANGE_MS, place(4))
  await wait(SETTLE_MS)
  await measure('Revenir à l’accueil', CHANGE_MS, place(1))
  await wait(SETTLE_MS)
  await measure('Ouvrir le plan', CHANGE_MS, () => world.press('console2'))
  await wait(SETTLE_MS)
  await measure('Quitter le plan', CHANGE_MS, () => world.press('console1'))
  await world.press('console6')
  await wait(3000)

  const arrived = world.drive()
  await until('.home.drive')
  await measure('Départ : la carte s’ouvre', CHANGE_MS)
  await wait(8000)
  await measure('Guidée à 50 km/h', 20_000)
  await measure('Agrandir les mesures', CHANGE_MS, touch('.home .ground'))
  await touch('.home .ground')()
  await wait(SETTLE_MS)
  await place(3)()
  await wait(SETTLE_MS)
  await measure('Données en roulant', 6000)
  await place(1)()
  await until('.home.split')
  await measure('Arrêt : la voiture revient', CHANGE_MS)
  await arrived
  return { phases, mounted, revealed, heap: { start, end: heap() } }
}

void run().then(showResults)
