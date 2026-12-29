/**
 * Prepares the danger zones kept on board: `bun run scripts/fetch-danger-zones.ts [file]`.
 *
 * Without a file: the fixed cameras published by the French State, under the Licence Ouverte 2.0.
 * With one: the « Zones de danger Europe CSV » of Lufop (ODbL 1.0), as it comes, zipped or not. To be downloaded by hand from
 * https://lufop.net/zones-de-danger-france-et-europe-asc-et-csv, which refuses anything but a person.
 *
 * To be run after `fetch-map.ts`: the roads of the map tell which way each camera looks, and where its zone lies.
 */
import { stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { dayOf, fromLufop, fromState, makeFile } from './danger-zones/make'
import { openRoads } from './danger-zones/roads'

const folder = join(import.meta.dir, '../apps/screen/public/map')
const target = join(folder, 'danger-zones.json')

const path = process.argv[2]
const found = path
  ? fromLufop(basename(path), Buffer.from(await Bun.file(path).arrayBuffer()), dayOf((await stat(path)).mtime))
  : await fromState()

const roads = await openRoads(join(folder, 'ile-de-france.pmtiles'))
if (!roads) console.warn('Carte absente : les zones ne suivront aucune route. Lancer « bun run scripts/fetch-map.ts », puis recommencer.')

const { source, dangers } = await makeFile(found, roads)
const size = await Bun.write(target, JSON.stringify({ source, dangers }))
const placed = dangers.filter(([, , , , , , , road]) => road).length
console.log(`Source : ${source.name}, ${source.date} (${source.licence})`)
console.log(`${target} : ${dangers.length} zones, dont ${placed} sur une route de la carte, ${Math.round(size / 1000)} ko`)
