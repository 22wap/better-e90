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
import { osmExtract } from './osm-extract'

/** The same engine as the public server and as `valhalla-mobile` on Android: tiles, requests and answers are interchangeable. */
const VALHALLA_VERSION = '3.9.3'
/** Speeds really driven by region and kind of road. Without them, crossing Paris would take half the real time. */
const SPEEDS = 'https://raw.githubusercontent.com/OpenStreetMapSpeeds/schema/master/default_speeds.json'
const COUNTRY = 'FR'
const REGION = 'IDF'
const MAX_THREADS = 8
const PORT = 4300

const target = join(import.meta.dir, '../data/routing')
const work = `${target}.partial`

/** Valhalla publishes its programs inside its Python package, for Linux and macOS alike. */
async function fetchEngine() {
  const platform = process.platform === 'darwin' ? 'macosx' : 'manylinux'
  const cpu = process.arch === 'x64' ? 'x86_64' : process.platform === 'darwin' ? 'arm64' : 'aarch64'
  const release = (await (await fetch(`https://pypi.org/pypi/pyvalhalla/${VALHALLA_VERSION}/json`)).json()) as {
    urls: { filename: string; url: string }[]
  }
  const wheel = release.urls.find(({ filename }) => filename.includes(platform) && filename.endsWith(`${cpu}.whl`))
  if (!wheel) throw new Error(`Valhalla n’est pas publié pour ${process.platform} ${process.arch}`)
  await $`curl -fsSL -o engine.zip ${wheel.url}`.cwd(work)
  await $`unzip -q engine.zip -d engine && rm engine.zip`.cwd(work)
}

/** An extract does not hold the borders of its country, so the engine cannot tell where it is: the region is given as the only one. */
async function fetchSpeeds() {
  const all = (await (await fetch(SPEEDS)).json()) as Record<string, unknown>[]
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
    listen: `tcp://*:${PORT}`,
    loopback: 'ipc://loopback.sock',
    interrupt: 'ipc://interrupt.sock',
    drain_seconds: 0,
  })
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
  const extract = await osmExtract()
  await rm(work, { recursive: true, force: true })
  await mkdir(work, { recursive: true })
  console.log(`Moteur d’itinéraire Valhalla ${VALHALLA_VERSION}…`)
  await fetchEngine()
  await fetchSpeeds()
  await writeConfig()
  console.log('Construction du réseau routier, quelques minutes…')
  await build(extract)
  await rename(work, target)
  console.log(`${target} : ${Math.round(Bun.file(join(target, 'tiles.tar')).size / 1e6)} Mo de routes`)
}
