/**
 * Asks the address book what a driver would, and counts the right first answers: `bun run scripts/bench-addresses.ts`.
 * `--all` prints every answer, and arguments are searched as they are.
 */
import { join } from 'node:path'
import { NUMBER_SCALE, readIndex, readNumbers } from '../apps/screen/src/navigation/engines/onboard/format'
import { PlaceBook } from '../apps/screen/src/navigation/engines/onboard/place-book'
import { plain } from '../apps/screen/src/navigation/engines/onboard/text'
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
  ['disneyland', /Disneyland .*777/],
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
  ['paris 15 rue de vaugirard', /^15 Rue de Vaugirard 75006/],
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

/** Written before the first try, asked after it. */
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

/** Asked last, once everything else was settled. */
const FINAL: typeof QUERIES = [
  ['gare du nord', /Gare du Nord.*75010/],
  ['45 rue de sevres paris', /^45 Rue de Sèvres 7500[67]/],
  ['bibliotheque francois mitterrand', /Fran[cç]ois[- ]Mitterrand.*75013/],
  ['arc de triomphe', /^Arc de Triomphe Monument · 75(008|116)/],
  ['aulnay sous bois', /^Aulnay-sous-Bois .*93600/],
  ['3 rue pasteur ivry', /^3 Rue (Louis )?Pasteur 94200|^Rue Pasteur 94200/],
  ['chatelet les halles', /Châtelet.*Halles.*7500[14]/],
  ['parly 2', /Parly ?2/],
  ['hopital robert debre', /Robert[- ]Debré.*75019/],
  ['11 av foch vincennes', /^11 Avenue Foch 94300/],
  ['provins', /^Provins .*77160/],
  ['rue st honore', /^Rue Saint[- ]Honoré 7500[18]/],
  ['la courneuve 8 mai 1945', /8 [Mm]ai 1945.*93120/],
  ['chateau de vaux le vicomte', /Vaux[- ]le[- ]Vicomte.*77950/],
  ['2 bd du palais', /^2 Boulevard du Palais 7500[14]/],
  ['accor arena', /^(Accor|Bercy).*Arena.*75012/i],
  ['cergy prefecture', /Cergy.*Préfecture.*95000/],
  ['rue de la fraternite bagnolet', /^Rue de la Fraternité 93170/],
  ['evry courcouronnes', /^[ÉE]vry-Courcouronnes .*91/],
  ['carrefour montesson', /^Carrefour.*78360/],
  ['ecole polytechnique palaiseau', /[ÉE]cole [Pp]olytechnique.*911/],
  ['saint germain en laye', /^Saint-Germain-en-Laye .*78100/],
  ['pantheon', /^Panthéon .*75005/],
  ['56 rue du faubourg saint antoine', /^56 Rue du Faubourg Saint[- ]Antoine 75012/],
  ['bouevard haussman', /^Boulevard Haussmann 7500[89]/],
]

const map = join(import.meta.dir, '../apps/screen/public/map')
const numbers = Bun.file(join(map, 'numbers.bin'))
const start = performance.now()
const index = readIndex(await Bun.file(join(map, 'places.bin')).arrayBuffer())
const book = new PlaceBook(index, (at, size) => numbers.slice(at, at + size).bytes())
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
    const mark = at === 0 ? ' ' : at < 0 ? '✗' : at + 1
    if (at !== 0 || process.argv.includes('--all'))
      console.log(`${mark} ${text}${sure ? '' : ' (?)'} → ${places.slice(0, 3).map(show).join(' | ')}`)
  }
  console.log(`${title} : ${first}/${queries.length} en premier, ${shown}/${queries.length} dans la liste\n`)
}

/** Always the same ones. */
function createDraw() {
  let seed = 90
  return (below: number) => {
    seed = (seed * 48271) % 2147483647
    return seed % below
  }
}

const SHORT_FORMS: [RegExp, string][] = [
  [/^avenue /, 'av '],
  [/^boulevard /, 'bd '],
  [/^rue /, 'r '],
  [/^place /, 'pl '],
  [/^allee /, 'all '],
  [/^impasse /, 'imp '],
  [/\bsaint\b/g, 'st'],
  [/\bgeneral\b/g, 'gal'],
  [/\bmarechal\b/g, 'mal'],
]
const shorten = (name: string) => SHORT_FORMS.reduce((text, [long, short]) => text.replace(long, short), name)

/** Real house numbers drawn all over the region, asked in several ways from Notre-Dame. Right: within 60 m. */
async function sample(count: number) {
  const draw = createDraw()
  const towns = index.towns.filter(town => town.numbers[1] > 100)
  const nameOf = (entry: number) => {
    const name = index.nameEntry.findLastIndex(first => first <= entry)
    return new TextDecoder().decode(index.nameText.subarray(index.nameStart[name], index.nameStart[name + 1]))
  }
  const misspell = (name: string) => {
    const word = name.split(' ').reduce((longest, next) => (next.length > longest.length ? next : longest))
    const at = 1 + draw(word.length - 2)
    return name.replace(word, word.slice(0, at) + word.slice(at + 1))
  }
  const ways: [title: string, write: (number: string, street: string, town: string, postcode: string) => string][] = [
    ['numéro, rue, commune', (number, street, town) => `${number} ${street} ${town}`],
    ['numéro, rue, code postal', (number, street, _, postcode) => `${number} ${street} ${postcode}`],
    ['commune d’abord', (number, street, town) => `${town} ${number} ${street}`],
    ['abréviations', (number, street, town) => `${number} ${shorten(street)} ${shorten(town)}`],
    ['une lettre oubliée', (number, street, town) => `${number} ${misspell(street)} ${town}`],
  ]
  const right = ways.map(() => ({ first: 0, shown: 0 }))
  for (let drawn = 0; drawn < count; drawn++) {
    const town = towns[draw(towns.length)]!
    const block = readNumbers(await numbers.slice(town.numbers[0], town.numbers[0] + town.numbers[1]).bytes())
    const at = draw(block.values.length)
    const street = plain(nameOf(block.streets[block.first.findLastIndex(first => first <= at)]!))
    const target: Point = [block.longitudes[at]! / NUMBER_SCALE, block.latitudes[at]! / NUMBER_SCALE]
    const number = `${block.values[at]}${index.suffixes[block.suffixes[at]!]}`
    for (const [way, [, write]] of ways.entries()) {
      const text = write(number, street, plain(town.name), town.postcode)
      const { places } = await ask(text, NOTRE_DAME)
      const place = places.findIndex(({ longitude, latitude }) => metresBetween([longitude, latitude], target) < 60)
      if (place === 0) right[way]!.first++
      if (place >= 0) right[way]!.shown++
      if (place !== 0 && process.argv.includes('--all')) console.log(`  ${text} → ${places.slice(0, 2).map(show).join(' | ')}`)
    }
  }
  console.log(`${count} adresses au hasard`)
  ways.forEach(([title], way) => {
    const share = (value: number) => `${((100 * value) / count).toFixed(1)} %`
    console.log(`  ${title} : ${share(right[way]!.first)} en premier, ${share(right[way]!.shown)} dans la liste`)
  })
  console.log()
}

if (typed.length) {
  for (const text of typed) {
    const { places, sure } = await ask(text, NOTRE_DAME)
    console.log(`${text}${sure ? '' : ' (?)'}`)
    for (const place of places)
      console.log(`  ${show(place)}  ${(metresBetween(NOTRE_DAME, [place.longitude, place.latitude]) / 1000).toFixed(1)} km`)
  }
} else {
  await score('Requêtes de réglage', QUERIES)
  await score('Deuxième série', UNSEEN)
  await score('Série finale', FINAL)
  await sample(1000)
}

times.sort((a, b) => a - b)
console.log(`Une recherche : ${times[times.length >> 1]!.toFixed(1)} ms (médiane), ${times.at(-1)!.toFixed(1)} ms au pire`)
