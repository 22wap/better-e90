/**
 * Makes the address book of Île-de-France, to search without network: `bun run scripts/fetch-addresses.ts`.
 * Streets and house numbers: Base Adresse Nationale (open licence). Other places: © OpenStreetMap contributors (ODbL).
 * The sources stay in `node_modules/.cache/`; delete `ban/` or `osm/` there to renew them.
 */
import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { get } from './download'
import { gunzipSync } from 'node:zlib'
import { isInArea, STREET, TOWN, type Kind } from '../apps/screen/src/navigation/engines/onboard/format'
import { plain, telling, wordsOf } from '../apps/screen/src/navigation/engines/onboard/text'
import { buildIndex, type Entry, type House, type Part } from './address-index'
import { osmExtract } from './osm-extract'
import { readFeatures, type Feature } from './osm-reader'
import { isNamedRoad, PLACE_KINDS } from './place-kinds'

const DEPARTMENTS = ['75', '77', '78', '91', '92', '93', '94', '95']
const ADDRESSES = 'https://adresse.data.gouv.fr/data/ban/adresses/latest/csv'
const TOWNS = 'https://geo.api.gouv.fr/communes?codeRegion=11&fields=nom,code,mairie,population'
/** Above, the number stands for a missing one. */
const HIGHEST_NUMBER = 5000
/** A second postcode of a town is a town of its own from there. */
const BIG_PART = 300
/** Degrees: about 500 m. */
const CELL = 0.005
/** Cells looked at around a place before giving up on its address. */
const REACH = 12
/** Two places of the same name closer than this are one, in degrees of latitude. */
const SAME_PLACE = { famous: 0.006, other: 0.0015 }
const FAMOUS = 0.55
const STREET_FAME = 0.2
/** From there, a place answers to its other names too. */
const NICKNAMED = 0.4
const NICKNAMES = ['alt_name', 'short_name', 'official_name', 'old_name', 'loc_name', 'name:fr', 'brand', 'iata']

const root = join(import.meta.dir, '..')
const cache = join(root, 'node_modules/.cache/ban')
const target = join(root, 'apps/screen/public/map')

async function download() {
  await mkdir(cache, { recursive: true })
  const missing = DEPARTMENTS.map(department => `adresses-${department}.csv.gz`).filter(file => !existsSync(join(cache, file)))
  if (missing.length) console.log('Base Adresse Nationale…')
  await Promise.all(
    missing.map(async file => {
      await $`curl -fsSL -o ${join(cache, `${file}.part`)} ${ADDRESSES}/${file}`
      await rename(join(cache, `${file}.part`), join(cache, file))
    }),
  )
  const towns = join(cache, 'towns.json')
  if (!existsSync(towns)) await Bun.write(towns, await (await get(TOWNS)).text())
  return (await Bun.file(towns).json()) as { nom: string; code: string; mairie: { coordinates: [number, number] }; population: number }[]
}

/** Fields between quotes hold their quotes twice. */
const fieldsOf = (line: string) =>
  line.includes('"')
    ? [...line.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g)].map(match => match[1]?.replaceAll('""', '"') ?? match[2] ?? '')
    : line.split(';')

/** `rue de la PAIX`, `All de la paix`: the first word in full, capitals where they belong. */
function tidy(name: string) {
  const words = name.trim().replaceAll('’', "'").split(/\s+/)
  const shouted = !/[a-zà-ÿ]/.test(name)
  const first = wordsOf(words[0]!)[0]
  if (first && first !== plain(words[0]!)) words[0] = { allee: 'Allée', residence: 'Résidence' }[first] ?? first
  return words
    .map((word, at) => {
      const lower = shouted ? word.toLowerCase() : word
      return at === 0 || (shouted && telling([word.toLowerCase(), 'x']).length > 1) ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower
    })
    .join(' ')
    .replace(/\b(Sainte?-)(\p{Ll})/gu, (_, saint: string, letter: string) => saint + letter.toUpperCase())
}

const parts = new Map<string, Part>()
/** How each street name is written, all towns together: the most careful way wins. */
const spellings = new Map<string, Map<string, number>>()

function readAddresses(csv: string) {
  const lines = csv.split('\n')
  const columns = fieldsOf(lines[0]!)
  const column = (name: string) => columns.indexOf(name)
  const [numero, rep, voie, cp, code, commune, ancienne, lon, lat] = [
    'numero',
    'rep',
    'nom_voie',
    'code_postal',
    'code_insee',
    'nom_commune',
    'nom_ancienne_commune',
    'lon',
    'lat',
  ].map(column) as [number, number, number, number, number, number, number, number, number]
  for (let at = 1; at < lines.length; at++) {
    const fields = fieldsOf(lines[at]!)
    const longitude = Number(fields[lon])
    const latitude = Number(fields[lat])
    const written = fields[voie]
    if (!written || !longitude || !isInArea([longitude, latitude])) continue
    const words = wordsOf(written)
    if (!words.length) continue
    const [, district] = fields[commune]!.match(/^Paris (\d+)e/) ?? []
    const former = fields[ancienne] && fields[ancienne] !== fields[commune] ? fields[ancienne] : ''
    const place = `${fields[cp]}|${fields[code]}|${former}`
    let part = parts.get(place)
    if (!part) {
      const also = district ? [`${district}e`, ...(fields[cp] === '75116' ? ['75016'] : [])] : former ? [former] : []
      part = {
        name: district ? 'Paris' : fields[commune]!,
        postcode: fields[cp]!,
        also,
        insee: fields[code]!,
        size: 0,
        streets: new Map(),
        id: 0,
      }
      parts.set(place, part)
    }
    part.size++
    const key = words.join(' ')
    const spelling = spellings.get(key) ?? new Map<string, number>()
    spelling.set(written, (spelling.get(written) ?? 0) + 1)
    spellings.set(key, spelling)
    let street = part.streets.get(key)
    if (!street) part.streets.set(key, (street = { key, part, houses: [] }))
    const value = Number(fields[numero])
    if (value < HIGHEST_NUMBER) street.houses.push({ value, suffix: fields[rep]!.toLowerCase(), longitude, latitude })
    else if (!street.houses.length) street.houses.push({ value: 0, suffix: '', longitude, latitude })
  }
}

function spell(key: string) {
  const care = (name: string) =>
    (/^\p{Lu}/u.test(name) ? 2 : 0) + (/\p{M}/u.test(name.normalize('NFD')) ? 4 : 0) + (/[a-z]/.test(name) ? 1 : 0)
  const [best] = [...spellings.get(key)!].sort(([a, seenA], [b, seenB]) => care(b) - care(a) || seenB - seenA)
  return tidy(best![0])
}

const middleOf = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/** The house nearest to the middle: a point of the street, even when it bends. */
function centreOf(houses: House[]) {
  const longitude = middleOf(houses.map(house => house.longitude))
  const latitude = middleOf(houses.map(house => house.latitude))
  const away = (house: House) => Math.hypot((house.longitude - longitude) * 0.66, house.latitude - latitude)
  return houses.reduce((best, house) => (away(house) < away(best) ? house : best))
}

/** Tells which town a place is in: the one of the nearest house. */
function createLocator() {
  const cells = new Map<string, { house: House; part: Part }[]>()
  const cellOf = (longitude: number, latitude: number) => [Math.floor(longitude / CELL), Math.floor(latitude / CELL)] as const
  for (const part of parts.values())
    for (const { houses } of part.streets.values())
      for (const house of houses) {
        const cell = cellOf(house.longitude, house.latitude).join()
        const known = cells.get(cell)
        if (known) known.push({ house, part })
        else cells.set(cell, [{ house, part }])
      }
  return (longitude: number, latitude: number) => {
    const [x, y] = cellOf(longitude, latitude)
    for (let reach = 1; reach <= REACH; reach *= 2) {
      let nearest: Part | undefined
      let least = Infinity
      for (let i = x - reach; i <= x + reach; i++)
        for (let j = y - reach; j <= y + reach; j++)
          for (const { house, part } of cells.get(`${i},${j}`) ?? []) {
            const away = Math.hypot((house.longitude - longitude) * 0.66, house.latitude - latitude)
            if (away < least) [least, nearest] = [away, part]
          }
      if (nearest) return nearest
    }
    return undefined
  }
}

/** 0.7 for a hamlet, 1 for Paris. */
const fameOfTown = (population: number) => 0.7 + 0.3 * Math.min(1, Math.max(0, (Math.log10(population) - 2) / 4.3))

function townEntries(communes: Awaited<ReturnType<typeof download>>) {
  const entries: Entry[] = []
  const add = (part: Part, name: string, fame: number, longitude: number, latitude: number) =>
    entries.push({ name, nicknames: [], part, longitude, latitude, kind: TOWN, fame })
  const byInsee = Map.groupBy(parts.values(), part => part.insee)
  for (const { nom, code, mairie, population } of communes) {
    const [longitude, latitude] = mairie.coordinates
    if (nom === 'Paris') {
      const paris: Part = { name: nom, postcode: '75000', also: [], insee: code, size: 0, streets: new Map(), id: 0 }
      parts.set(paris.postcode, paris)
      add(paris, nom, 1, longitude, latitude)
      continue
    }
    const own = (byInsee.get(code) ?? []).toSorted((a, b) => b.size - a.size)
    const main = own.find(part => !part.also.length) ?? own[0]
    if (main) add(main, nom, fameOfTown(population), longitude, latitude)
    else console.warn(`Sans adresse : ${nom}`)
  }
  for (const part of parts.values()) {
    if (part.size < BIG_PART || entries.some(entry => entry.part === part)) continue
    const { longitude, latitude } = centreOf([...part.streets.values()].flatMap(street => street.houses))
    const [other] = part.also
    const name = part.name === 'Paris' ? `Paris ${other} Arrondissement` : (other ?? part.name)
    // About 2.5 people per address, 10 in Paris.
    add(part, name, fameOfTown(part.size * (part.name === 'Paris' ? 10 : 2.5)) * (other ? 1 : 0.5), longitude, latitude)
  }
  return entries
}

/** Roads without any house number. */
function bareStreets(roads: Feature[], locate: ReturnType<typeof createLocator>) {
  const entries = new Map<string, Entry>()
  for (const { tags, longitude, latitude } of roads) {
    const part = isInArea([longitude, latitude]) && locate(longitude, latitude)
    const key = wordsOf(tags.name!).join(' ')
    if (!part || !key || part.streets.has(key)) continue
    entries.set(`${part.postcode} ${part.name} ${key}`, {
      name: tidy(tags.name!),
      nicknames: [],
      part,
      longitude,
      latitude,
      kind: STREET,
      fame: STREET_FAME,
    })
  }
  return [...entries.values()]
}

const labels = [...new Set(PLACE_KINDS.map(({ label }) => label))]
const kinds: Kind[] = [
  { label: null, also: [] },
  { label: null, also: [] },
  ...labels.map(label => ({ label, also: PLACE_KINDS.find(kind => kind.label === label)!.also ?? [] })),
]

function placeEntries(places: Feature[], locate: ReturnType<typeof createLocator>, towns: Set<string>) {
  const found = places.flatMap(({ tags, longitude, latitude }) => {
    const kind = PLACE_KINDS.find(({ fits }) => fits(tags))
    const name = (tags.name ?? tags.brand)?.trim().replaceAll('’', "'")
    if (!kind || !name || !wordsOf(name).length || !isInArea([longitude, latitude])) return []
    if (kind.label === 'Localité' && towns.has(name)) return []
    const fame = Math.min(1, kind.fame + ('wikidata' in tags || 'wikipedia' in tags ? 0.12 : 0))
    const nicknames = fame >= NICKNAMED ? NICKNAMES.flatMap(key => tags[key]?.split(';') ?? []) : []
    return [{ name, nicknames, longitude, latitude, kind: 2 + labels.indexOf(kind.label), fame }]
  })
  const kept = new Map<string, typeof found>()
  for (const place of found.sort((a, b) => b.fame - a.fame)) {
    const key = wordsOf(place.name).join(' ')
    const same = kept.get(key) ?? []
    const reach = place.fame >= FAMOUS ? SAME_PLACE.famous : SAME_PLACE.other
    if (same.some(other => Math.hypot((other.longitude - place.longitude) * 0.66, other.latitude - place.latitude) < reach)) continue
    kept.set(key, [...same, place])
  }
  return [...kept.values()].flat().flatMap((place): Entry[] => {
    const part = locate(place.longitude, place.latitude)
    return part ? [{ ...place, part }] : []
  })
}

const communes = await download()
const extract = await osmExtract()
console.log('Adresses…')
for (const department of DEPARTMENTS)
  readAddresses(new TextDecoder().decode(gunzipSync(await Bun.file(join(cache, `adresses-${department}.csv.gz`)).bytes())))
const locate = createLocator()
const streets = [...parts.values()].flatMap(part =>
  [...part.streets.values()].map((street): Entry => {
    const { longitude, latitude } = centreOf(street.houses)
    return {
      name: spell(street.key),
      nicknames: [],
      part,
      longitude,
      latitude,
      kind: STREET,
      fame: STREET_FAME + Math.min(0.1, street.houses.length / 3000),
      street,
    }
  }),
)
console.log('Lieux et rues d’OpenStreetMap…')
const features = await readFeatures(
  extract,
  tags => isNamedRoad(tags) || (('name' in tags || 'brand' in tags) && PLACE_KINDS.some(({ fits }) => fits(tags))),
)
const [roads, places] = [features.filter(({ tags }) => isNamedRoad(tags)), features.filter(({ tags }) => !isNamedRoad(tags))]
const entries = [
  ...townEntries(communes),
  ...streets,
  ...bareStreets(roads, locate),
  ...placeEntries(places, locate, new Set(communes.map(({ nom }) => nom))),
]
const { places: file, numbers, ...counts } = buildIndex(entries, [...parts.values()], kinds)
await mkdir(target, { recursive: true })
await Bun.write(join(target, 'places.bin'), file)
await Bun.write(join(target, 'numbers.bin'), numbers)
const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} Mo`
console.log(`${entries.length} lieux et rues, ${counts.names} noms, ${counts.words} mots, ${parts.size} communes et codes postaux`)
console.log(`places.bin : ${megabytes(file.length)}, numbers.bin : ${megabytes(numbers.length)}`)
