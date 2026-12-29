/**
 * Prepares the danger zones kept on board: `bun run scripts/fetch-danger-zones.ts [file]`.
 *
 * Without a file: the fixed cameras published by the French State, under the Licence Ouverte 2.0.
 * With one: the « Zones de danger Europe CSV » of Lufop (ODbL 1.0), as it comes, zipped or not. To be downloaded by hand from
 * https://lufop.net/zones-de-danger-france-et-europe-asc-et-csv, which refuses anything but a person.
 *
 * To be run after `fetch-map.ts`: the roads of the map tell which way each camera looks, and where its zone lies.
 */
import { mkdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { get } from './download'
import type { DangerFile, DangerSource } from '../apps/screen/src/danger/data'
import { placeZone, roadNeeded } from './danger-zones/place'
import { decode, readCameras, unzip, type Camera } from './danger-zones/read'
import { openRoads } from './danger-zones/roads'

const DATASET = 'https://www.data.gouv.fr/api/1/datasets/liste-des-radars-fixes-en-france/'
const LUFOP = 'https://lufop.net/zones-de-danger-france-et-europe-asc-et-csv'

const folder = join(import.meta.dir, '../apps/screen/public/map')
const target = join(folder, 'danger-zones.json')

type Collection = { source: DangerSource; cameras: Camera[] }

const day = (date: Date) => date.toISOString().slice(0, 10)

async function fromState(): Promise<Collection> {
  const dataset = (await (await get(DATASET)).json()) as {
    page: string
    resources: { format: string; url: string; last_modified: string }[]
  }
  const files = dataset.resources.filter(({ format }) => format === 'csv')
  const latest = files.toSorted((one, other) => other.last_modified.localeCompare(one.last_modified))[0]
  if (!latest) throw new Error(`Aucun fichier CSV dans ${DATASET}`)
  const response = await fetch(latest.url)
  if (!response.ok) throw new Error(`${latest.url} : ${response.status}`)
  return {
    source: { name: 'ministère de l’Intérieur', licence: 'Licence Ouverte 2.0', url: dataset.page, date: latest.last_modified.slice(0, 10) },
    cameras: readCameras([{ name: '', text: decode(await response.bytes()), date: null }]),
  }
}

async function fromLufop(path: string): Promise<Collection> {
  const bytes = Buffer.from(await Bun.file(path).arrayBuffer())
  const files = bytes.toString('latin1', 0, 2) === 'PK' ? unzip(bytes) : [{ name: basename(path), text: decode(bytes), date: null }]
  const dates = files.flatMap(({ date }) => date ?? []).toSorted((one, other) => other.getTime() - one.getTime())
  return {
    source: { name: 'Lufop', licence: 'ODbL 1.0', url: LUFOP, date: day(dates[0] ?? (await stat(path)).mtime) },
    cameras: readCameras(files),
  }
}

const path = process.argv[2]
const { source, cameras } = await (path ? fromLufop(path) : fromState())
if (!cameras.length) throw new Error('Aucune zone lue : ce fichier n’a pas la forme attendue (longitude, latitude, description)')

const roads = await openRoads(join(folder, 'ile-de-france.pmtiles'))
if (!roads) console.warn('Carte absente : les zones ne suivront aucune route. Lancer « bun run scripts/fetch-map.ts », puis recommencer.')

const file: DangerFile = { source, dangers: [] }
for (const camera of cameras) {
  file.dangers.push(placeZone(camera, roads && (await roads.watchedBy(camera, road => roadNeeded(camera, road)))))
}
await mkdir(folder, { recursive: true })
const size = await Bun.write(target, JSON.stringify(file))
const placed = file.dangers.filter(([, , , , , , , road]) => road).length
console.log(`Source : ${source.name}, ${source.date} (${source.licence})`)
console.log(`${target} : ${cameras.length} zones, dont ${placed} sur une route de la carte, ${Math.round(size / 1000)} ko`)
