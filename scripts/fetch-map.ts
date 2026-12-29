/**
 * Fetches the offline map of Île-de-France, about 120 MB, once: `bun run scripts/fetch-map.ts`.
 * To renew it, delete `apps/screen/public/map/` first.
 */
import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { mkdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { downloadProgram } from './download'

const TOOL_VERSION = '1.31.2'
const TOOLS: Record<string, { file: string; sha256: string }> = {
  'darwin arm64': { file: 'go-pmtiles-1.31.2_Darwin_arm64.zip', sha256: '40528f7f616fcbf91207cd48c8fc023d213f6d86c0cbf1f748732803d1880f3d' },
  'darwin x64': { file: 'go-pmtiles-1.31.2_Darwin_x86_64.zip', sha256: '1f0dc02eee6c58312dd6c509faee1b5c32f0596568af1bf51f1b034e7a88a65b' },
  'linux arm64': { file: 'go-pmtiles_1.31.2_Linux_arm64.tar.gz', sha256: 'f8bd47e7ea866863489cad588fbaf2f31f42e5821f7a03f009b3769f05801cb1' },
  'linux x64': { file: 'go-pmtiles_1.31.2_Linux_x86_64.tar.gz', sha256: '3ed7dbf4ec2e6dfe5e25b6f70d1ffc932729f93c86db353bf514dd71010a312f' },
}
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
  const tool = TOOLS[`${process.platform} ${process.arch}`]
  if (!tool) throw new Error(`L’outil pmtiles n’existe pas pour ${process.platform} ${process.arch}`)
  const { file, sha256 } = tool
  console.log(`Outil pmtiles ${TOOL_VERSION}…`)
  const archive = join(cache, file)
  await downloadProgram(`https://github.com/protomaps/go-pmtiles/releases/download/v${TOOL_VERSION}/${file}`, archive, sha256)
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
