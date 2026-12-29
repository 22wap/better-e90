import { computed, ref, shallowRef, type Ref } from 'vue'
import { readDangers, type Dangers } from './data'
import { freshness, openDangers, tooFew, type DangerEntry, type DangerSource, type MirrorIndex } from './file'

/** Why nothing has changed on board. */
export type Setback = 'offline' | 'unreachable' | 'unusable' | 'unsaved'
export type Outcome = 'found' | 'current' | 'updated' | Setback

/** What is remembered of the mirror from one start to the next. */
export type Notes = { askedAt: number; seen: DangerEntry | null }

type Options = {
  mirror: string
  onBoard: Readonly<Ref<{ source: DangerSource; count: number } | null | undefined>>
  save(text: string): Promise<void>
  adopt(dangers: Dangers): void
  notes: { load(): Notes | null; save(notes: Notes): void }
}

const INDEX_TIMEOUT_MS = 10_000
const FILE_TIMEOUT_MS = 60_000
const DAY_MS = 86_400_000

class Failure extends Error {
  constructor(readonly why: Setback) {
    super(why)
  }
}

function readIndex(text: string): DangerEntry {
  const entry = (JSON.parse(text) as MirrorIndex).dangerZones
  if (!entry || !/^[\w-]+\.json$/.test(entry.file) || typeof entry.source !== 'string' || !Date.parse(entry.date) || !Number.isFinite(entry.count)) {
    throw new Error('Not an index')
  }
  return entry
}

export type DangerUpdate = ReturnType<typeof createUpdate>

/** Fetches newer danger zones. Until everything about them is right and they are kept, what is on board does not move. */
export function createUpdate({ mirror, onBoard, save, adopt, notes }: Options) {
  const seen = shallowRef(notes.load()?.seen ?? null)
  const running = ref<'searching' | 'updating' | null>(null)

  const isBetter = (source: string, date: string) =>
    !onBoard.value || freshness(source, date) > freshness(onBoard.value.source.name, onBoard.value.source.date)
  /** What the mirror has better than what is on board. */
  const found = computed(() => (seen.value && isBetter(seen.value.source, seen.value.date) ? seen.value : null))

  async function download(file: string, timeout: number) {
    if (!navigator.onLine) throw new Failure('offline')
    try {
      const response = await fetch(`${mirror.replace(/\/$/, '')}/${file}`, { signal: AbortSignal.timeout(timeout) })
      if (response.ok) return await response.text()
    } catch {
      throw new Failure(navigator.onLine ? 'unreachable' : 'offline')
    }
    throw new Failure('unreachable')
  }

  /** Anything wrong with what came is the same for the driver. */
  async function understand<T>(read: () => T | Promise<T>) {
    try {
      return await read()
    } catch (error) {
      console.error(error)
      throw new Failure('unusable')
    }
  }

  function note(entry: DangerEntry | null) {
    seen.value = entry
    notes.save({ askedAt: Date.now(), seen: entry })
  }

  async function ask() {
    const index = await download('index.json', INDEX_TIMEOUT_MS)
    note(await understand(() => readIndex(index)))
  }

  async function read(text: string, { count }: DangerEntry) {
    const file = openDangers(text)
    if (file.dangers.length !== count || tooFew(count, onBoard.value?.count ?? 0)) throw new Error(`${file.dangers.length} zones, ${count} announced`)
    if (!isBetter(file.source.name, file.source.date)) throw new Error('Older than announced')
    return readDangers(file)
  }

  async function attempt(kind: NonNullable<typeof running.value>, work: () => Promise<Outcome>): Promise<Outcome> {
    running.value = kind
    try {
      return await work()
    } catch (error) {
      if (error instanceof Failure) return error.why
      throw error
    } finally {
      running.value = null
    }
  }

  return {
    found,
    running,
    search: () =>
      attempt('searching', async () => {
        await ask()
        return found.value ? 'found' : 'current'
      }),
    /** Asks again first: the mirror may have changed since. */
    install: () =>
      attempt('updating', async () => {
        await ask()
        const wanted = found.value
        if (!wanted) return 'current'
        const text = await download(wanted.file, FILE_TIMEOUT_MS)
        const dangers = await understand(() => read(text, wanted))
        await save(text).catch((error: unknown) => {
          console.error(error)
          throw new Failure('unsaved')
        })
        adopt(dangers)
        return 'updated'
      }),
    /** Once a day at most, and without a word when it fails. The clock of the head unit may have jumped either way. */
    async lookOnceADay() {
      const askedAt = notes.load()?.askedAt ?? -Infinity
      if (!navigator.onLine || running.value || Math.abs(Date.now() - askedAt) < DAY_MS) return
      note(seen.value)
      await ask().catch(() => {})
    },
  }
}
