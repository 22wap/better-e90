/**
 * Asks the address book what a driver would, and counts the right first answers: `bun run scripts/bench-addresses.ts`.
 * `--all` prints every answer, and arguments are searched as they are.
 */
import { join } from 'node:path'
import { readIndex } from '../apps/screen/src/navigation/engines/onboard/format'
import { PlaceBook } from '../apps/screen/src/navigation/engines/onboard/place-book'
import { metresBetween } from '../apps/screen/src/navigation/geometry'
import type { Place, Point } from '../apps/screen/src/navigation/types'

const NOTRE_DAME: Point = [2.3499, 48.853]
const VERSAILLES: Point = [2.1301, 48.8014]
const MEAUX: Point = [2.8787, 48.9603]

/** What is typed, what the first answer must look like (name, then detail), and from where. */
const QUERIES: [text: string, expected: RegExp, near?: Point][] = [
  ['12 rue de la paix paris', /^12 Rue de la Paix 75002 Paris/],
  ['rue de la republique 93200', /^Rue de la République 93200 Saint-Denis/],
  ['gare de lyon', /Gare de Lyon .*75012/],
  ['la defense', /^La Défense /],
  ['Tour Eiffel', /^Tour Eiffel .*750/],
  ['10 av des champs elysees', /^10 Avenue des Champs[- ][ÉE]lysées 75008/],
  ['221 bd raspail paris', /^221 Boulevard Raspail 75014/],
  ['5 bis rue mouffetard', /^5 (bis )?Rue Mouffetard 75005/],
  ['st denis', /^Saint-Denis .*93200/],
  ['versailles', /^Versailles .*78000/],
  ['chateau de versailles', /^Château de Versailles .*78000/],
  ['aeroport charles de gaulle', /Charles[- ]de[- ]Gaulle.*(Aéroport|Terminal)/],
  ['cdg', /Charles[- ]de[- ]Gaulle.*(Aéroport|Terminal)/],
  ['orly', /Orly/],
  ['stade de france', /^Stade de France .*Saint-Denis/],
  ['disneyland', /^Disneyland.*777/],
  ['parc des princes', /^Parc des Princes .*75016/],
  ['creteil soleil', /Créteil Soleil .*94000/],
  ['velizy 2', /Vélizy ?2/],
  ['hopital necker', /Necker.*75015/],
  ['pitie salpetriere', /Salpêtrière.*75013/],
  ['10 place du general de gaulle antony', /^10 Place du Général de Gaulle 92160/],
  ['avenue du gal leclerc maisons alfort', /^Avenue du Général Leclerc 94700/],
  ['rue jean jaures', /^Rue Jean[- ]Jaurès/],
  ['12 rue du 8 mai 1945', /^12 Rue du 8 Mai 1945/],
  ['8 rue du 8 mai 1945 nanterre', /Rue du 8 Mai 1945 92000/],
  ['montparnase', /Montparnasse/],
  ['rue de la repubique montreuil', /^Rue de la République 93100/],
  ['boulevard voltere paris', /^Boulevard Voltaire 75011/],
  ['paris 15 rue de vaugirard', /Rue de Vaugirard 75015/],
  ['rue de vaugirard paris 15e', /^Rue de Vaugirard 75015/],
  ['fontainebleau', /^Fontainebleau .*77300/],
  ['chateau de fontainebleau', /^Château de Fontainebleau .*77300/],
  ['mairie de vincennes', /(Mairie|Hôtel de Ville).*94300/],
  ['gare de versailles chantiers', /Versailles.Chantiers.*78000/],
  ['issy les moulineaux', /^Issy-les-Moulineaux .*92130/],
  ['la vallee village', /Vallée Village/],
  ['ikea velizy', /^IKEA.*Vélizy/i],
  ['rue de rivol', /^Rue de Rivoli 750/],
  ['place de la rep', /^(Place de la )?République .*750(03|10|11)|^Place de la République 750/],
  ['avenue de la republique', /^Avenue de la République 77100 Meaux/, MEAUX],
  ['avenue de paris', /^Avenue de Paris 78000/, VERSAILLES],
  ['4 temps', /4 Temps/],
  ['sacre coeur', /Sacré-Cœur.*75018/],
  ['93210', /^Saint-Denis .*93210/],
]

/** Asked once the ranking was set, never used to set it. */
const UNSEEN: typeof QUERIES = [
  ['34 quai de la loire paris', /^34 Quai de la Loire 75019/],
  ['place d italie', /^Place d'Italie .*75013/],
  ['gare st lazare', /Saint-Lazare.*7500[89]/],
  ['bois de vincennes', /^Bois de Vincennes/],
  ['7 r des martyrs', /^7 Rue des Martyrs 75009/],
  ['hopital beaujon clichy', /Beaujon.*92110/],
  ['rosny 2', /Rosny ?2/],
  ['1 rue victor hugo levallois', /^1 Rue Victor Hugo 92300/],
  ['marne la vallee chessy', /Chessy.*7770/],
  ['roland garros', /Roland[- ]Garros.*75016/],
  ['rambouillet', /^Rambouillet .*78120/],
  ['3 allee des tilleuls 77', /^3 Allée des Tilleuls 77/],
  ['bd de la liberation st denis', /^Boulevard de la Libération 93200/],
  ['musee du louvre', /^Musée du Louvre .*75001/],
  ['l ile adam', /^L'Isle-Adam .*95290/],
  ['22 avenue de la grande armee', /^22 Avenue de la Grande[- ]Armée 75017/],
  ['ferme de viltain', /Viltain.*78350/],
  ['porte de versailles', /^Porte de Versailles .*75015/],
  ['centre commercial belle epine', /Belle [ÉE]pine.*94/],
  ['rue des petits chams', /^Rue des Petits[- ]Champs 7500[12]/],
  ['mantes la jolie gare', /Mantes.*Gare · 78200/],
  ['zenith paris', /^(Le )?Zénith.*75019/],
  ['25 rue gambetta 92100', /^25 (Rue|Avenue|Boulevard).*Gambetta 92100/],
  ['champigny sur marne', /^Champigny-sur-Marne .*94500/],
  ['musee d orsay', /^Musée d'Orsay .*75007/],
]

const map = join(import.meta.dir, '../apps/screen/public/map')
const numbers = Bun.file(join(map, 'numbers.bin'))
const start = performance.now()
const book = new PlaceBook(readIndex(await Bun.file(join(map, 'places.bin')).arrayBuffer()), (at, size) => numbers.slice(at, at + size).bytes())
console.log(`Ouverture : ${Math.round(performance.now() - start)} ms`)

const show = ({ name, detail }: Place) => `${name} ${detail}`
const typed = process.argv.slice(2).filter(argument => argument !== '--all')
const times: number[] = []

async function ask(text: string, near: Point) {
  const from = performance.now()
  const found = await book.find(text, near)
  times.push(performance.now() - from)
  return found
}

async function score(title: string, queries: typeof QUERIES) {
  let first = 0
  let shown = 0
  for (const [text, expected, near = NOTRE_DAME] of queries) {
    const { places, sure } = await ask(text, near)
    const at = places.findIndex(place => expected.test(show(place)))
    if (at === 0) first++
    if (at >= 0) shown++
    if (at !== 0 || process.argv.includes('--all')) console.log(`${at === 0 ? '  ' : `${at < 0 ? '✗' : at + 1} `}${text}${sure ? '' : ' (?)'} → ${places.slice(0, 3).map(show).join(' | ')}`)
  }
  console.log(`${title} : ${first}/${queries.length} en premier, ${shown}/${queries.length} dans la liste\n`)
}

if (typed.length) {
  for (const text of typed) {
    const { places, sure } = await ask(text, NOTRE_DAME)
    console.log(`${text}${sure ? '' : ' (?)'}\n${places.map(place => `  ${show(place)}  ${(metresBetween(NOTRE_DAME, [place.longitude, place.latitude]) / 1000).toFixed(1)} km`).join('\n')}`)
  }
} else {
  await score('Requêtes de réglage', QUERIES)
  await score('Requêtes jamais vues', UNSEEN)
}

times.sort((a, b) => a - b)
console.log(`Une recherche : ${times[times.length >> 1]!.toFixed(1)} ms (médiane), ${times.at(-1)!.toFixed(1)} ms au pire`)
