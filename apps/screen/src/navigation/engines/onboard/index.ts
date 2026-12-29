import type { Place, Point } from '../../types'
import type { Findings } from './place-book'
import type { Answer, Question } from './worker'

/** The files made by `scripts/fetch-addresses.ts`, next to the map. */
const BASE = () => new URL(`${import.meta.env.BASE_URL}map/`, location.href).href

type Waiting = { resolve(answer: Answer): void; reject(reason: unknown): void }
type Asked = { find: string; near: Point | null } | { describe: Point }
const waiting = new Map<number, Waiting>()
let worker: Worker | undefined
let asked = 0

function open() {
  // Its name tells it where the files are: it opens them at once.
  const opened = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: BASE() })
  opened.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
    waiting.get(data.id)?.resolve(data)
    waiting.delete(data.id)
  })
  // Its script did not load: nobody will answer. The next question tries again.
  opened.addEventListener('error', () => {
    opened.terminate()
    worker = undefined
    for (const { reject } of waiting.values()) reject(new Error('No address book'))
    waiting.clear()
  })
  return opened
}

/** Away from the main thread: not a frame is lost while typing. */
async function ask(question: Asked, signal: AbortSignal) {
  signal.throwIfAborted()
  worker ??= open()
  const id = asked++
  const answer = await new Promise<Answer>((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    signal.addEventListener('abort', () => waiting.delete(id) && reject(signal.reason), { once: true })
    worker!.postMessage({ id, ...question } satisfies Question)
  })
  if ('error' in answer) throw new Error(answer.error)
  return answer
}

/** Addresses and places of Île-de-France, without any network. Fails when its files are not there. */
export const onboard = {
  /** Opens the address book, so that the first letter typed is answered as quickly as the next ones. */
  prepare() {
    worker ??= open()
  },
  async find(text: string, near: Point | null, signal: AbortSignal): Promise<Findings> {
    const answer = await ask({ find: text, near }, signal)
    return 'found' in answer ? answer.found : { places: [], sure: false }
  },
  async describe(point: Point, signal: AbortSignal): Promise<Place | null> {
    const answer = await ask({ describe: point }, signal)
    return 'described' in answer ? answer.described : null
  },
}
