import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fromState, makeFile } from '../../../scripts/danger-zones/make'
import { openRoads } from '../../../scripts/danger-zones/roads'
import { fetchMap } from '../../../scripts/offline-map'
import { tooFew } from '../../screen/src/danger/file'
import type { Shelf } from './shelf'

const DAY_MS = 86_400_000
const RETRY_MS = 3_600_000

/** Fetches the map if it is not there, then what the State publishes. */
async function refresh(shelf: Shelf, folder: string, map: string) {
  if (!existsSync(map)) await fetchMap(map, join(folder, 'tools'))
  const found = await fromState()
  const known = shelf.best()?.count ?? 0
  if (tooFew(found.cameras.length, known)) throw new Error(`${found.cameras.length} zones seulement, contre ${known} en ligne`)
  const { source, date, count } = await shelf.keep('state', await makeFile(found, await openRoads(map)))
  console.log(`${source}, ${date} : ${count} zones`)
}

/** Every day, for ever. A failure leaves the last good file where it is. `done`: after each success. */
export async function refreshDaily(shelf: Shelf, folder: string, map: string, done: () => void) {
  for (;;) {
    try {
      await refresh(shelf, folder, map)
      done()
      await Bun.sleep(DAY_MS)
    } catch (error) {
      console.error('Mise à jour manquée, nouvel essai dans une heure :', error)
      await Bun.sleep(RETRY_MS)
    }
  }
}
