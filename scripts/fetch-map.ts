/**
 * Fetches the offline map of Île-de-France, about 120 MB, once: `bun run scripts/fetch-map.ts`.
 * To renew it, delete `apps/screen/public/map/` first.
 */
import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchMap } from './offline-map'

const root = join(import.meta.dir, '..')
const target = join(root, 'apps/screen/public/map/ile-de-france.pmtiles')

if (existsSync(target)) {
  console.log(`La carte est déjà là : ${target}`)
} else {
  await fetchMap(target, join(root, 'node_modules/.cache/pmtiles'))
  console.log(`${target} : ${Math.round((await stat(target)).size / 1e6)} Mo`)
}
