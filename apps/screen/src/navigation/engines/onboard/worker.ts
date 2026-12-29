import type { Place, Point } from '../../types'
import { readIndex } from './format'
import { PlaceBook, type Findings } from './place-book'

export type Question = { id: number } & ({ find: string; near: Point | null } | { describe: Point })
export type Answer = { id: number } & ({ found: Findings } | { described: Place | null } | { error: string })

async function openBook(base: string) {
  const places = await fetch(`${base}places.bin`)
  if (!places.ok) throw new Error(`No places on board: ${places.status}`)
  return new PlaceBook(readIndex(await places.arrayBuffer()), async (start, size) => {
    const block = await fetch(`${base}numbers.bin`, { headers: { range: `bytes=${start}-${start + size - 1}` } })
    if (block.status !== 206) throw new Error(`No house numbers: ${block.status}`)
    return new Uint8Array(await block.arrayBuffer())
  })
}

let book: Promise<PlaceBook> | undefined

/** Kept once open. After a failure, the next question tries again. */
const opened = () =>
  (book ??= openBook(self.name).catch((error: unknown) => {
    book = undefined
    throw error
  }))
opened().catch(() => {})

async function answer(question: Question): Promise<Answer> {
  const { id } = question
  try {
    const places = await opened()
    return 'find' in question
      ? { id, found: await places.find(question.find, question.near) }
      : { id, described: await places.describe(question.describe) }
  } catch (error) {
    return { id, error: String(error) }
  }
}

self.addEventListener('message', async ({ data }: MessageEvent<Question>) => self.postMessage(await answer(data)))
