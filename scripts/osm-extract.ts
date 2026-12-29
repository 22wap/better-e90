import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { mkdir, rename } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const SOURCE = 'https://download.geofabrik.de/europe/france/ile-de-france-latest.osm.pbf'
const path = join(import.meta.dir, '../node_modules/.cache/osm/ile-de-france.osm.pbf')

/** OpenStreetMap over Île-de-France, about 340 MB, downloaded the first time. Delete it to renew it. */
export async function osmExtract() {
  if (!existsSync(path)) {
    console.log('OpenStreetMap, Île-de-France…')
    await mkdir(dirname(path), { recursive: true })
    await $`curl -fSL --progress-bar -o ${path}.part ${SOURCE}`
    await rename(`${path}.part`, path)
  }
  return path
}
