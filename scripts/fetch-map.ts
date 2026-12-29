/**
 * Fetches the offline map of Île-de-France, about 120 MB, once: `bun run scripts/fetch-map.ts`.
 * To renew it, delete `apps/screen/public/map/` first.
 */
import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { mkdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'

const TOOL_VERSION = '1.31.2'
const BUILDS = 'https://build.protomaps.com'
/** West, south, east, north. */
const AREA = '1.44,48.12,3.56,49.24'
/** Every road and its name is there. One more level adds 180 MB of building details, and triangles the head unit would have to draw. */
const MAX_ZOOM = 14
/** Daily builds appear in the morning and are kept about a week. */
const DAYS_BACK = 7
const DAY_MS = 86_400_000

const root = join(import.meta.dir, '..')
const cache = join(root, 'node_modules/.cache/pmtiles')
const target = join(root, 'apps/screen/public/map/ile-de-france.pmtiles')

/** The `pmtiles` command-line tool, downloaded the first time. */
async function tool() {
  const binary = join(cache, `pmtiles-${TOOL_VERSION}`)
  if (existsSync(binary)) return binary
  const cpu = process.arch === 'arm64' ? 'arm64' : 'x86_64'
  const file =
    process.platform === 'darwin' ? `go-pmtiles-${TOOL_VERSION}_Darwin_${cpu}.zip` : `go-pmtiles_${TOOL_VERSION}_Linux_${cpu}.tar.gz`
  console.log(`Outil pmtiles ${TOOL_VERSION}…`)
  const archive = join(cache, file)
  await $`curl -fsSL -o ${archive} https://github.com/protomaps/go-pmtiles/releases/download/v${TOOL_VERSION}/${file}`
  await $`tar -xf ${archive} -C ${cache} pmtiles`
  await rename(join(cache, 'pmtiles'), binary)
  await $`rm ${archive}`
  return binary
}

async function latestBuild() {
  for (let days = 0; days <= DAYS_BACK; days++) {
    const date = new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10).replaceAll('-', '')
    const url = `${BUILDS}/${date}.pmtiles`
    if ((await fetch(url, { method: 'HEAD' })).ok) return url
  }
  throw new Error(`Aucune carte trouvée sur ${BUILDS} ces ${DAYS_BACK} derniers jours`)
}

if (existsSync(target)) {
  console.log(`La carte est déjà là : ${target}`)
} else {
  await mkdir(cache, { recursive: true })
  await mkdir(join(target, '..'), { recursive: true })
  const pmtiles = await tool()
  const build = await latestBuild()
  console.log(`Extrait de ${build}…`)
  const partial = join(cache, 'ile-de-france.pmtiles')
  await $`${pmtiles} extract ${build} ${partial} --bbox=${AREA} --maxzoom=${MAX_ZOOM}`
  await rename(partial, target)
  console.log(`${target} : ${Math.round((await stat(target)).size / 1e6)} Mo`)
}
