import { afterAll, beforeEach, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import type { DangerFile, DangerRow, MirrorIndex } from '../../screen/src/danger/file'
import { startMirror } from '../src/server'
import { openShelf } from '../src/shelf'

const TOKEN = 'a-token-for-the-tests'
const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10)

const folders: string[] = []
const servers: ReturnType<typeof startMirror>[] = []
afterAll(async () => {
  for (const server of servers) await server.stop(true)
  for (const folder of folders) await rm(folder, { recursive: true })
})

const row = (at: number): DangerRow => [2 + at / 1000, 48, 'fixed', 50, 100, 100, 1, null, 0]
const stateFile = (date: string, count = 100): DangerFile => ({
  source: { name: 'ministère de l’Intérieur', licence: 'Licence Ouverte 2.0', url: '', date },
  dangers: Array.from({ length: count }, (_, at) => row(at)),
})
const lufop = (count: number) => Array.from({ length: count }, (_, at) => `${(2 + at / 1000).toFixed(4)}, 48.5, "Radar Fixe FR 80"`).join('\n')

/** An archive of one file, dated from the first of January 2020. */
function zip(name: string, text: string) {
  const packed = deflateRawSync(text)
  const head = Buffer.alloc(30 + name.length)
  head.writeUInt32LE(0x04034b50, 0)
  head.writeUInt16LE(name.length, 26)
  head.write(name, 30)
  const entry = Buffer.alloc(46 + name.length)
  entry.writeUInt32LE(0x02014b50, 0)
  entry.writeUInt16LE(8, 10)
  entry.writeUInt16LE((40 << 9) | (1 << 5) | 1, 14)
  entry.writeUInt32LE(packed.length, 20)
  entry.writeUInt16LE(name.length, 28)
  entry.write(name, 46)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(head.length + packed.length, 16)
  return Buffer.concat([head, packed, entry, end])
}

let folder: string
let address: string
let shelf: Awaited<ReturnType<typeof openShelf>>

async function start() {
  shelf = await openShelf(folder)
  const server = startMirror({
    port: 0,
    hostname: '127.0.0.1',
    token: TOKEN,
    shelf,
    roads: async () => ({ watchedBy: async () => null }),
    lastRefresh: () => null,
  })
  servers.push(server)
  address = server.url.href
}

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'mirror-'))
  folders.push(folder)
  await start()
})

const online = async () => ((await (await fetch(`${address}index.json`)).json()) as MirrorIndex).dangerZones
const send = (body: string | Buffer<ArrayBuffer>, { action = 'publish', date = daysAgo(0), token = TOKEN } = {}) =>
  fetch(`${address}lufop/${action}?${new URLSearchParams({ name: 'zones.csv', date })}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body,
  })

test('the most recent source is served, Lufop first within the same month', async () => {
  await shelf.keep('state', stateFile(daysAgo(10)))
  expect((await send(lufop(90), { date: daysAgo(30) })).status).toBe(200)
  expect(await online()).toMatchObject({ source: 'Lufop', count: 90, date: daysAgo(30) })

  await shelf.keep('state', stateFile(daysAgo(0)))
  expect((await online())!.source).toBe('Lufop')
  // The State goes on publishing, nobody brings a newer Lufop.
  await shelf.keep('lufop', { ...stateFile(daysAgo(40)), source: { name: 'Lufop', licence: 'ODbL 1.0', url: '', date: daysAgo(40) } })
  expect((await online())!.source).toBe('ministère de l’Intérieur')
})

test('what is published is served whole, to any page, and is still there after a restart', async () => {
  await send(lufop(90))
  const entry = (await online())!
  await start()
  expect(await online()).toEqual(entry)

  const response = await fetch(address + entry.file)
  expect(response.headers.get('access-control-allow-origin')).toBe('*')
  expect(response.headers.get('cache-control')).toContain('immutable')
  const text = await response.text()
  expect(Buffer.byteLength(text)).toBe(entry.bytes)
  expect((JSON.parse(text) as DangerFile).dangers).toHaveLength(90)
})

test('a file is read without being published', async () => {
  await shelf.keep('state', stateFile(daysAgo(0)))
  expect(await (await send(lufop(90), { action: 'read' })).json()).toEqual({ source: 'Lufop', date: daysAgo(0), count: 90 })
  expect((await online())!.source).toBe('ministère de l’Intérieur')
})

test('a wrong token is refused, then the right one too once there were too many', async () => {
  expect((await send(lufop(90), { token: 'something-else' })).status).toBe(401)
  expect((await send(lufop(90))).status).toBe(200)
  for (let i = 0; i < 9; i++) await send('', { token: `guess-${i}` })
  expect((await send(lufop(90))).status).toBe(429)
})

test('a refused file changes nothing', async () => {
  await shelf.keep('state', stateFile(daysAgo(0)))
  const before = await online()
  const refused = {
    'nothing in it': 'Bonjour',
    'cut short': lufop(10),
    'not an archive': Buffer.from('PK, but no more than that'),
    'older, by the date in the archive': zip('zones.csv', lufop(90)),
    'a bomb': zip('zones.csv', '0'.repeat(50_000_000)),
  }
  for (const [why, body] of Object.entries(refused)) {
    const response = await send(body)
    expect([why, response.status]).toEqual([why, 422])
    expect(((await response.json()) as { problem: string }).problem).not.toBeEmpty()
  }
  expect((await send(lufop(90), { date: daysAgo(-30) })).status).toBe(422)
  expect(await online()).toEqual(before)
})
