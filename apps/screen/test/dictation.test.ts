import { expect, test } from 'bun:test'
import { createDictation, type Heard } from '../src/assistant/onboard/dictation'
import { understand } from '../src/assistant/onboard/grammar'
import { readNumber } from '../src/assistant/onboard/numbers'
import { SAMPLE_RATE, type Hearing, type Recognizer, type Word } from '../src/assistant/onboard/tinyasr'

const screens = ['Accueil', 'Musique', 'Musique : Playlists', 'Données', 'Données : Pilotage', 'Réglages', 'Réglages : Musique et voix', 'Réglages : Stationnement']
const read = (text: string, choosing = false) =>
  understand(text, { screens, choosing })
    ?.orders.map(({ name, args }) => [name, ...Object.values(args).flat()].join(' '))
    .join(' + ') ?? null

test('understands what a driver says, as the engine writes it', () => {
  const said: [text: string, orders: string | null][] = [
    ['Emmène-moi à la gare de Melin.', 'go_to la gare de melin'],
    ['Conduis-moi aux douze rues de la paix à Paris.', 'go_to 12 rue de la paix a paris'],
    ['Allez à Velesy II.', 'go_to velesy 2'],
    ['Mais le GPS pour Rambouillet.', 'go_to rambouillet'],
    ['Trouve-moi une station-service.', 'go_to station service'],
    ['Va aux 3 Fontaines.', 'go_to 3 fontaines'],
    ['Rentre à la maison.', 'go_home_or_to_work home'],
    ['On va à la maison de la radio.', 'go_to la maison de la radio'],
    ['Je vais au bureau.', 'go_home_or_to_work work'],
    ['Annule l’itinéraire.', 'stop_guidance'],
    ['Annule.', 'end'],
    ['Je ne veux pas payer de péage.', 'set_route_options true'],
    ['N’évite plus les péages.', 'set_route_options false'],
    ['Tu peux reprendre l’autoroute.', 'set_route_options false'],
    ['Emmène-moi à Provins sans autoroute.', 'set_route_options true + go_to provins'],
    ['Mais la musique en pause.', 'control_music pause'],
    ['Lance la musique.', 'control_music play'],
    ['Passe à la chanson suivante.', 'control_music next'],
    ['C’est quoi cette chanson?', 'read_car music'],
    ['Quelle est la température d’huile?', 'read_car oil'],
    ['Combien de kilomètres je peux faire avec ce plan?', 'read_car range'],
    ['On arrive à quelle heure?', 'read_car trip'],
    ['Montre-moi la page musique.', 'open_screen Musique'],
    ['Ouvre les playlists.', 'open_screen Musique : Playlists'],
    ['Montre la caméra de recul.', 'show_parking'],
    ['Ouvre la caméra.', 'show_parking'],
    ['Vue de stationnement.', 'show_parking'],
    ['Ouvre la page stationnement.', 'open_screen Réglages : Stationnement'],
    ['Emmène-moi au parking de la gare.', 'go_to parking de la gare'],
    ['Ferme la caméra.', null],
    ['Mets la carte avec le nord en haut.', 'orient_map north'],
    ['Est un écran.', 'screen_off'],
    ['Va à Brie et Angonnes.', 'go_to brie et angonnes'],
    ['Évite les péages et mets la musique.', 'set_route_options true + control_music play'],
    ['Ma grand-mère adorait les confitures de cerise.', null],
    ['Quel temps fera-t-il demain à Lyon?', null],
    ['Verrouillez les portes.', null],
    ['Ouvre le coffre.', null],
  ]
  expect(said.map(([text]) => [text, read(text)])).toEqual(said)
})

test('picks a place by its number only while there is a choice', () => {
  expect(read('La deuxième.', true)).toBe('choose_place 2')
  expect(read('Numéro trois.', true)).toBe('choose_place 3')
  expect(read('La deuxième.')).toBeNull()
})

test('reads the numbers of French addresses', () => {
  const numbers: [string, number][] = [
    ['douze rue', 12],
    ['vingt et un', 21],
    ['soixante et onze', 71],
    ['quatre vingts', 80],
    ['quatre vingt dix sept', 97],
    ['cent vingt trois', 123],
    ['deux cents', 200],
    ['mille deux cent', 1200],
  ]
  expect(numbers.map(([text]) => readNumber(text.split(' '))?.value)).toEqual(numbers.map(([, value]) => value))
  expect(readNumber(['rue', 'douze'])).toBeNull()
})

const word = (text: string): Word => ({ text, start: 0, end: 0 })

/** Writes one word for each second of voice, and never decides that a sentence is over. */
function slowRecognizer(): Recognizer {
  return {
    listen() {
      let voiced = 0
      let words: Word[] = []
      return {
        hear(samples): Hearing[] {
          if (samples.some(sample => Math.abs(sample) > 0.2)) voiced += samples.length / SAMPLE_RATE
          if (Math.floor(voiced) <= words.length) return []
          words = [...words, word('mot')]
          return [{ type: 'partial', open: words, tail: [] }]
        },
        finish: () => [{ type: 'commit', words: [...words, word('fin.')] }],
        close() {},
      }
    },
  }
}

test('hears the pauses above the noise of the road, and starts afresh after each sentence', () => {
  const heard: Heard[] = []
  const dictation = createDictation(slowRecognizer(), '', told => void heard.push(told))
  let seed = 1
  const noise = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 0.1
  const play = (seconds: number, voice: number) =>
    dictation.hear(Float32Array.from({ length: seconds * SAMPLE_RATE }, (_, i) => noise() + voice * Math.sin(i * 0.8)))

  play(1, 0)
  play(2.2, 0.4)
  expect(heard.at(-1)).toEqual({ text: 'mot mot', pause: 'none' })
  play(0.75, 0)
  expect(heard.at(-1)).toEqual({ text: 'mot mot', pause: 'short' })
  play(0.4, 0)
  expect(heard.at(-1)).toEqual({ text: 'mot mot', pause: 'long' })
  dictation.finish(true)
  expect(heard.at(-1)).toEqual({ text: 'mot mot fin.', pause: 'over' })
  play(1.2, 0.4)
  expect(heard.at(-1)).toEqual({ text: 'mot', pause: 'none' })
})
