/**
 * Prepares routing without network over Île-de-France, once: `bun run scripts/build-routes.ts`.
 * About 400 MB to download, a few minutes and 4 GB of memory to build, 600 MB kept in `data/routing/`. Needs python3 and unzip.
 * To renew it, delete `data/routing/` and the extract of `osm-extract.ts` first.
 */
import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { downloadProgram, get } from './download'
import { osmExtract } from './osm-extract'

/** The same engine as the public server and as `valhalla-mobile` on Android: tiles, requests and answers are interchangeable. */
const VALHALLA_VERSION = '3.9.3'
/** The machines it exists for. */
const WHEELS: Record<string, { file: string; sha256: string }> = {
  'darwin arm64': {
    file: 'pyvalhalla-3.9.3-cp312-abi3-macosx_15_0_arm64.whl',
    sha256: '6dd2f5178fceef31a0b0cdfb905243a1603dfbd9f6e77f598507f97fd0eb134f',
  },
  'linux arm64': {
    file: 'pyvalhalla-3.9.3-cp312-abi3-manylinux_2_28_aarch64.whl',
    sha256: 'ae53672819129a7dbe18c097d5413cb35b289503d9d289816431955c652b1cd8',
  },
  'linux x64': {
    file: 'pyvalhalla-3.9.3-cp312-abi3-manylinux_2_28_x86_64.whl',
    sha256: '3b9aea5b8035ca5a5cb3073f8ca36a85402ec6cc6b629e47f3f1e7bc5a4d7873',
  },
}
/** Speeds really driven by region and kind of road. Without them, crossing Paris would take half the real time. */
const SPEEDS = 'https://raw.githubusercontent.com/OpenStreetMapSpeeds/schema/master/default_speeds.json'
const COUNTRY = 'FR'
const REGION = 'IDF'
const MAX_THREADS = 8
const PORT = 4300
/** What the screen asks for, and nothing heavier: anyone who reaches the service may use it. */
const ACTIONS = ['route', 'trace_attributes', 'status']

const target = join(import.meta.dir, '../data/routing')
const work = `${target}.partial`

/** Valhalla publishes its programs inside its Python package. */
async function fetchEngine(wheel: { file: string; sha256: string }) {
  const { urls } = (await (await get(`https://pypi.org/pypi/pyvalhalla/${VALHALLA_VERSION}/json`)).json()) as { urls: { filename: string; url: string }[] }
  const { url } = urls.find(({ filename }) => filename === wheel.file)!
  await downloadProgram(url, join(work, 'engine.zip'), wheel.sha256)
  await $`unzip -q engine.zip -d engine && rm engine.zip`.cwd(work)
}

/** An extract does not hold the borders of its country, so the engine cannot tell where it is: the region is given as the only one. */
async function fetchSpeeds() {
  const all = (await (await get(SPEEDS)).json()) as Record<string, unknown>[]
  const { 'iso3166-1': _country, 'iso3166-2': _region, ...speeds } = all.find(
    entry => entry['iso3166-1'] === COUNTRY && entry['iso3166-2'] === REGION,
  )!
  await Bun.write(join(work, 'speeds.json'), JSON.stringify([speeds]))
}

/** Every path is relative to the folder, which can be moved. */
async function writeConfig() {
  const config = await $`python3 engine/valhalla/valhalla_build_config.py`.cwd(work).json()
  Object.assign(config.mjolnir, {
    tile_dir: 'tiles',
    tile_extract: 'tiles.tar',
    admin: './admins.sqlite',
    default_speeds_config: 'speeds.json',
    concurrency: Math.min(MAX_THREADS, availableParallelism()),
  })
  Object.assign(config.httpd.service, {
    listen: `tcp://127.0.0.1:${PORT}`,
    loopback: 'ipc://loopback.sock',
    interrupt: 'ipc://interrupt.sock',
    drain_seconds: 0,
  })
  config.loki.actions = ACTIONS
  for (const stage of ['loki', 'thor', 'odin']) config[stage].service.proxy = `ipc://${stage}.sock`
  await Bun.write(join(work, 'valhalla.json'), JSON.stringify(config, null, 2))
}

async function build(extract: string) {
  const programs = 'engine/valhalla/bin'
  await $`nice ${programs}/valhalla_build_admins -c valhalla.json ${extract}`.cwd(work).quiet()
  await $`nice ${programs}/valhalla_build_tiles -c valhalla.json ${extract}`.cwd(work).quiet()
  await $`python3 engine/valhalla/valhalla_build_extract.py -c valhalla.json`.cwd(work).quiet()
  await $`rm -r tiles admins.sqlite`.cwd(work)
}

if (existsSync(target)) {
  console.log(`Les routes sont déjà là : ${target}`)
} else {
  const wheel = WHEELS[`${process.platform} ${process.arch}`]
  if (!wheel) throw new Error(`Valhalla n’est pas publié pour ${process.platform} ${process.arch}`)
  const missing = ['curl', 'unzip', 'python3'].filter(tool => !Bun.which(tool))
  if (missing.length) throw new Error(`Il manque : ${missing.join(', ')}`)
  const extract = await osmExtract()
  await rm(work, { recursive: true, force: true })
  await mkdir(work, { recursive: true })
  console.log(`Moteur d’itinéraire Valhalla ${VALHALLA_VERSION}…`)
  await fetchEngine(wheel)
  await fetchSpeeds()
  await writeConfig()
  console.log('Construction du réseau routier, quelques minutes…')
  await build(extract)
  await rename(work, target)
  console.log(`${target} : ${Math.round(Bun.file(join(target, 'tiles.tar')).size / 1e6)} Mo de routes`)
}
