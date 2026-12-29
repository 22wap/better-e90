import { createHash } from 'node:crypto'
import { mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { freshness, openDangers, tooFew, type DangerEntry, type DangerFile, type DangerSource } from '../../screen/src/danger/file'

const origins = ['state', 'lufop'] as const
type Origin = (typeof origins)[number]
type Copy = { entry: DangerEntry; plain: Buffer<ArrayBuffer>; packed: Buffer<ArrayBuffer> }

const dayFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })
const day = (date: string) => dayFormat.format(new Date(date))

function copyOf(text: string): Copy {
  const { source, dangers } = openDangers(text)
  const plain = Buffer.from(text)
  const file = `danger-zones-${createHash('sha256').update(plain).digest('hex').slice(0, 16)}.json`
  return { entry: { file, source: source.name, date: source.date, count: dangers.length, bytes: plain.length }, plain, packed: gzipSync(plain) }
}

export type Shelf = Awaited<ReturnType<typeof openShelf>>

/** The last good file of each source, kept in `folder`. The best of them is the one given to the screens. */
export async function openShelf(folder: string) {
  await mkdir(folder, { recursive: true })
  const copies = new Map<Origin, Copy>()
  const pathOf = (origin: Origin) => join(folder, `${origin}.json`)
  for (const origin of origins) {
    const file = Bun.file(pathOf(origin))
    if (await file.exists()) copies.set(origin, copyOf(await file.text()))
  }

  function best(): DangerEntry | null {
    const entries = [...copies.values()].map(({ entry }) => entry)
    return entries.toSorted((one, other) => freshness(other.source, other.date) - freshness(one.source, one.date))[0] ?? null
  }

  return {
    best,
    find: (name: string) => [...copies.values()].find(({ entry }) => entry.file === name) ?? null,
    /** Why such a file would not do, in the words shown to whoever brings it. */
    objection(source: Pick<DangerSource, 'name' | 'date'>, count: number) {
      const current = best()
      if (!current) return null
      if (tooFew(count, current.count)) return `${count} zones seulement, contre ${current.count} en ligne : ce fichier paraît incomplet`
      if (freshness(source.name, source.date) >= freshness(current.source, current.date)) return null
      return `Ce fichier du ${day(source.date)} est plus ancien que les données en ligne (${current.source}, ${day(current.date)})`
    },
    async keep(origin: Origin, file: DangerFile) {
      const text = JSON.stringify(file)
      const copy = copyOf(text)
      await Bun.write(`${pathOf(origin)}.part`, text)
      await rename(`${pathOf(origin)}.part`, pathOf(origin))
      copies.set(origin, copy)
      return copy.entry
    },
  }
}
