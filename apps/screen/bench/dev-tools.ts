export const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Thirty seconds of patience, and a little more on a busy machine. */
export async function retry<T>(attempt: () => Promise<T>, what: string): Promise<T> {
  for (let left = 300; ; left--) {
    try {
      return await attempt()
    } catch (error) {
      if (!left) throw new Error(what, { cause: error })
      await wait(100)
    }
  }
}

export async function open(address: string) {
  const socket = new WebSocket(address)
  const { promise, resolve, reject } = Promise.withResolvers<void>()
  socket.onopen = () => resolve()
  socket.onerror = () => reject(new Error(address))
  await promise
  return socket
}

type Answer = { id: number; result?: unknown; error?: { message: string } }
type Evaluated<T> = { result: { value: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }

/** The least of the DevTools protocol. */
export async function devTools(address: string) {
  const socket = await open(address)
  const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>()
  let last = 0
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(String(data)) as Answer
    const asked = waiting.get(answer.id)
    waiting.delete(answer.id)
    if (answer.error) asked?.reject(new Error(answer.error.message))
    else asked?.resolve(answer.result)
  }
  /** The caller names what the protocol documents for `method`. */
  function send<T = unknown>(method: string, params: object = {}) {
    const { promise, resolve, reject } = Promise.withResolvers<unknown>()
    waiting.set(++last, { resolve, reject })
    socket.send(JSON.stringify({ id: last, method, params }))
    return promise as Promise<T>
  }
  return {
    send,
    async run<T>(expression: string): Promise<T> {
      const { result, exceptionDetails } = await send<Evaluated<T>>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value
    },
  }
}

export type DevTools = Awaited<ReturnType<typeof devTools>>
