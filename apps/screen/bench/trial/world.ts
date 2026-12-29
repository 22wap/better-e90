import { PROTOCOL_VERSION, type ScreenMessage, type SignalPatch } from '@e90/protocol'
import type { Heard, Recording } from './recording'

type Side = 'car' | 'device'
const isSide = (name: string | undefined): name is Side => name === 'car' || name === 'device'

/** Everything the page finds outside of itself, played from the recording. The code of the screen does not know. */
export function playWorld(recording: Recording, preferences: object) {
  const sockets = new Map<Side, Played>()
  /** What a socket that opens must be told first. */
  const known: Record<Side, object> = { car: {}, device: {} }

  function say(from: Side, values: object) {
    Object.assign(known[from], values)
    sockets.get(from)?.receive(from === 'car' ? { type: 'signals', values } : { type: 'state', state: values })
  }

  class Played extends EventTarget {
    static readonly OPEN = 1
    readyState = 0
    onmessage: ((event: { data: string }) => void) | null = null
    onclose: (() => void) | null = null

    constructor(address: string) {
      super()
      const side = new URL(address).pathname.split('/').at(-1)
      if (!isSide(side)) return
      setTimeout(() => {
        this.readyState = 1
        sockets.set(side, this)
        this.receive({ type: 'hello', version: PROTOCOL_VERSION, name: 'Trajet enregistré', software: '1' })
        say(side, known[side])
      })
    }
    /** As text, like the real one: reading it is part of what is measured. */
    receive(message: object) {
      this.onmessage?.({ data: JSON.stringify(message) })
    }
    send(data: string) {
      const { id } = JSON.parse(data) as ScreenMessage
      setTimeout(() => this.receive({ type: 'result', id, result: { ok: true } }))
    }
    close() {
      this.readyState = 3
    }
  }
  window.WebSocket = Played as unknown as typeof WebSocket

  // The driver's own settings and trip are neither used nor touched.
  const storage = new Map([['e90.preferences', JSON.stringify(preferences)]])
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
  })

  const online = window.fetch
  window.fetch = (async (request, options) => {
    const address = String(request)
    if (address.endsWith('/route')) return Response.json(recording.route)
    return online(request, options)
  }) as typeof fetch

  let timer = 0
  /** Resolves at the end, which never comes when it starts again and again. */
  function play(part: Heard[], again: boolean) {
    clearTimeout(timer)
    const { promise, resolve } = Promise.withResolvers<void>()
    let startedAt = performance.now()
    let index = 0
    function next() {
      const now = performance.now() - startedAt
      while (index < part.length && part[index]![0] <= now) say(part[index]![1], part[index++]![2])
      if (index === part.length) {
        if (!again) return resolve()
        index = 0
        startedAt = performance.now()
      }
      timer = window.setTimeout(next, Math.max(0, part[index]![0] - (performance.now() - startedAt)))
    }
    next()
    return promise
  }

  return {
    park: () => void play(recording.parked, true),
    drive: () => play(recording.drive, false),
    async press(button: 'console1' | 'console2' | 'console3' | 'console4' | 'console6') {
      say('car', { [`controls.${button}`]: true } satisfies SignalPatch)
      await new Promise(resolve => setTimeout(resolve, 150))
      say('car', { [`controls.${button}`]: false } satisfies SignalPatch)
    },
  }
}
