import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { shallowRef } from 'vue'
import type { Dangers } from '../src/danger/data'
import { freshness, type DangerRow } from '../src/danger/file'
import { createUpdate, type Notes } from '../src/danger/update'

const STATE = 'ministère de l’Intérieur'
const row = (at: number): DangerRow => [2 + at / 1000, 48, 'fixed', 50, 100, 100, 1, null, 0]
const fileOf = (source: string, date: string, dangers: unknown[]) => JSON.stringify({ source: { name: source, licence: '', url: '', date }, dangers })
const rows = (count: number) => Array.from({ length: count }, (_, at) => row(at))

/** What the mirror says, and what it then gives. */
let entry: object
let content: string | (() => Response)
let asked: string[]
const mirror = Bun.serve({
  port: 0,
  fetch(request) {
    const { pathname } = new URL(request.url)
    asked.push(pathname)
    if (pathname === '/index.json') return Response.json({ dangerZones: entry })
    return typeof content === 'string' ? new Response(content) : content()
  },
})
// It says there what the driver has no use for.
const complaints = spyOn(console, 'error').mockImplementation(() => {})
afterAll(() => {
  complaints.mockRestore()
  return mirror.stop(true)
})

function offer(source: string, date: string, count: number, dangers: unknown[] = rows(count)) {
  entry = { file: 'danger-zones-1.json', source, date, count, bytes: 0 }
  content = fileOf(source, date, dangers)
}

let online: boolean
let saved: string | null
beforeEach(() => {
  asked = []
  online = true
  saved = null
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
})

/** A screen with 100 zones of the State on board, from the first of March. */
function screen(save = async (text: string) => void (saved = text)) {
  const onBoard = shallowRef({ source: { name: STATE, licence: '', url: '', date: '2026-03-01' }, count: 100 })
  let kept: Notes | null = null
  const update = createUpdate({
    mirror: mirror.url.href,
    onBoard,
    save,
    adopt: ({ source, all }: Dangers) => (onBoard.value = { source, count: all.length }),
    notes: { load: () => kept, save: notes => (kept = notes) },
  })
  return { update, onBoard }
}

test('between two files, the most recent, and Lufop within the same month', () => {
  expect(freshness(STATE, '2026-03-02')).toBeGreaterThan(freshness(STATE, '2026-03-01'))
  expect(freshness('Lufop', '2026-03-01')).toBeGreaterThan(freshness(STATE, '2026-03-25'))
  expect(freshness('Lufop', '2026-03-01')).toBeLessThan(freshness(STATE, '2026-04-15'))
})

test('searched, found, fetched, kept and used', async () => {
  offer('Lufop', '2026-03-10', 120)
  const { update, onBoard } = screen()
  expect(await update.search()).toBe('found')
  expect(onBoard.value.count).toBe(100)
  expect(await update.install()).toBe('updated')
  expect(onBoard.value).toMatchObject({ source: { name: 'Lufop', date: '2026-03-10' }, count: 120 })
  expect(saved).toBe(content as string)
  expect(update.found.value).toBeNull()
})

test('older data is not offered', async () => {
  offer(STATE, '2026-02-01', 120)
  const { update } = screen()
  expect(await update.search()).toBe('current')
  expect(await update.install()).toBe('current')
  expect(asked).not.toContain('/danger-zones-1.json')
})

test('data that is not what was announced changes nothing', async () => {
  const wrong: Record<string, () => void> = {
    'a page of a hotel': () => (content = '<html>Bienvenue</html>'),
    'far fewer zones': () => offer('Lufop', '2026-03-10', 10),
    'another count': () => offer('Lufop', '2026-03-10', 120, rows(119)),
    'an older file': () => (content = fileOf('Lufop', '2025-01-01', rows(120))),
    'a wrong row': () => offer('Lufop', '2026-03-10', 120, [...rows(119), [2, null, 'fixed', 50, 0, 0, 1, null, 0]]),
    'an endless road': () => offer('Lufop', '2026-03-10', 120, [...rows(119), [2, 48, 'fixed', 50, 0, 0, 1, [0, 0, 1e15, 0], 0]]),
  }
  for (const [why, spoil] of Object.entries(wrong)) {
    offer('Lufop', '2026-03-10', 120)
    spoil()
    const { update, onBoard } = screen()
    expect([why, await update.install()]).toEqual([why, 'unusable'])
    expect(onBoard.value.count).toBe(100)
    expect(saved).toBeNull()
  }
})

test('a download cut in the middle changes nothing, and can be done again', async () => {
  offer('Lufop', '2026-03-10', 120)
  const whole = content as string
  content = () =>
    new Response(
      new ReadableStream({
        async start(controller) {
          controller.enqueue(new TextEncoder().encode(whole.slice(0, 500)))
          await Bun.sleep(20)
          controller.error(new Error('Cut'))
        },
      }),
    )
  const { update, onBoard } = screen()
  expect(await update.install()).toBeOneOf(['unreachable', 'unusable'])
  expect([onBoard.value.count, saved]).toEqual([100, null])
  content = whole
  expect(await update.install()).toBe('updated')
})

test('what cannot be kept is not used either', async () => {
  offer('Lufop', '2026-03-10', 120)
  const { update, onBoard } = screen(() => Promise.reject(new Error('Disk full')))
  expect(await update.install()).toBe('unsaved')
  expect(onBoard.value.count).toBe(100)
})

test('looks by itself once a day, and only with a network', async () => {
  offer('Lufop', '2026-03-10', 120)
  const { update } = screen()
  online = false
  await update.lookOnceADay()
  expect(asked).toBeEmpty()
  online = true
  await update.lookOnceADay()
  await update.lookOnceADay()
  expect(asked).toEqual(['/index.json'])
  expect(update.found.value).toMatchObject({ source: 'Lufop' })
  online = false
  expect(await update.search()).toBe('offline')
})
