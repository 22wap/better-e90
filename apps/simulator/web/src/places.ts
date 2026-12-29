import { byId, make, setText } from './dom'
import type { quickActions } from './quick-actions'
import roads from './roads.json'

type Point = [number, number]
export type Spot = { road: Point[]; /** km/h: leaves at once instead of being parked there. */ speed?: number }

const GEOCODER = 'https://data.geopf.fr/geocodage/search'
const LOOP_START: Point = [2.283265, 48.877653]

/** Real places, each with the road from there to the loop around Paris. */
/** `known`: the name it can have on the screen, which the bench cannot see: only the driver can put it there. */
const spots: (Spot & { label: string; about: string; known?: string })[] = [
  { label: 'Maison', about: '4 avenue de Paris, Versailles', known: 'Domicile', road: roads.home as Point[] },
  { label: 'Travail', about: '20 boulevard Diderot, Paris', known: 'Travail', road: roads.work as Point[] },
  { label: 'Ailleurs', about: 'Basilique de Saint-Denis', road: roads.elsewhere as Point[] },
  { label: 'Avant un radar', about: 'A4 vers Paris, radar fixe à 1,5 km, limite 110', road: roads.camera as Point[], speed: 110 },
  { label: 'Boucle de Paris', about: 'Porte Maillot, au départ', road: [LOOP_START] },
]

const COORDINATES = /^\s*(-?\d+(?:[.,]\d+)?)\s*[;,\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/

/** « 48,8777 ; 2,2833 », « 48.8777, 2.2833 », or an address. */
async function find(text: string): Promise<{ label: string; point: Point } | null> {
  const [, latitude, longitude] = COORDINATES.exec(text)?.map(part => Number(part.replace(',', '.'))) ?? []
  if (latitude !== undefined && longitude !== undefined) return { label: text.trim(), point: [longitude, latitude] }
  const answer = await fetch(`${GEOCODER}?${new URLSearchParams({ q: text, limit: '1' })}`)
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
  const { features } = (await answer.json()) as { features: { geometry: { coordinates: Point }; properties: { label: string } }[] }
  const [found] = features
  return found ? { label: found.properties.label, point: found.geometry.coordinates } : null
}

/** Puts the car somewhere else in one click. */
export function places({ place }: Pick<ReturnType<typeof quickActions>, 'place'>) {
  const status = byId('placeStatus')
  const copy = byId('placeCopy')
  const address = byId<HTMLInputElement>('address')
  const go = byId('addressGo')
  /** Counts the choices: a slow answer must not undo a newer one. */
  let choice = 0

  function say(text: string, toCopy = '') {
    setText(status, text)
    setText(copy, 'Copier l’adresse')
    copy.dataset.address = toCopy
    // The browser only lends its clipboard to localhost and https; the address stays there to be read.
    copy.hidden = !toCopy || !navigator.clipboard
  }

  copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(copy.dataset.address!)
    setText(copy, 'Adresse copiée')
  })

  byId('spots').append(
    ...spots.map(({ label, about, known, ...spot }) => {
      const button = make('button', { type: 'button', textContent: label, title: about })
      button.addEventListener('click', () => {
        choice++
        if (known) say(`${about}. L’écran ne connaît ce lieu que si vous le lui donnez : touchez sa carte, ${known}, Enregistrer ma position.`, about)
        else say(about)
        place(button, spot)
      })
      return button
    }),
  )

  byId<HTMLFormElement>('addressForm').addEventListener('submit', async event => {
    event.preventDefault()
    const text = address.value
    if (!text.trim()) return
    const mine = ++choice
    say('Recherche…')
    try {
      const found = await find(text)
      if (mine !== choice) return
      say(found ? found.label : `Introuvable : ${text}`)
      if (found) place(go, { road: [found.point] })
    } catch {
      if (mine === choice) say('La recherche d’adresse ne répond pas. Des coordonnées marchent sans elle.')
    }
  })
}
