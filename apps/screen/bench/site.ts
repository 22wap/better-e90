import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** The built page and the map next to it, which is read piece by piece. `answers`: what is asked of services, always the same. */
export function serve(folders: string[], answers: Record<string, object> = {}) {
  return Bun.serve({
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname
      if (answers[path]) return Response.json(answers[path])
      const found = folders.map(folder => join(folder, path === '/' ? 'index.html' : path)).find(existsSync)
      if (!found) return new Response('not found', { status: 404 })
      const file = Bun.file(found)
      const range = request.headers.get('range')?.match(/bytes=(\d+)-(\d+)/)
      if (!range) return new Response(file)
      const [from, to] = [Number(range[1]), Math.min(Number(range[2]), file.size - 1)]
      return new Response(file.slice(from, to + 1), { status: 206, headers: { 'content-range': `bytes ${from}-${to}/${file.size}` } })
    },
  })
}
