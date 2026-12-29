import { join } from 'node:path'
import { openRoads } from '../../../scripts/danger-zones/roads'
import { refreshDaily } from './refresh'
import { startMirror } from './server'
import { openShelf } from './shelf'

const SHORTEST_TOKEN = 20

const { env } = process
const folder = env.MIRROR_DATA ?? join(import.meta.dir, '../../../data/mirror')
const map = env.MIRROR_MAP ?? join(folder, 'ile-de-france.pmtiles')
const token = env.MIRROR_TOKEN || null
if (token && token.length < SHORTEST_TOKEN) throw new Error(`MIRROR_TOKEN : ${SHORTEST_TOKEN} signes au moins`)

let lastRefresh: Date | null = null
const shelf = await openShelf(folder)
const server = startMirror({
  port: Number(env.PORT ?? 4400),
  hostname: env.HOST ?? '127.0.0.1',
  token,
  shelf,
  roads: () => openRoads(map),
  lastRefresh: () => lastRefresh,
})
console.log(`Miroir : ${server.url}${token ? '' : ' (publication fermée : MIRROR_TOKEN)'}`)

// Files appear whole or not at all: it may stop at any moment.
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())

await refreshDaily(shelf, folder, map, () => (lastRefresh = new Date()))
