import { join } from 'node:path'
import { dayOf, fromLufop, makeFile } from '../../../scripts/danger-zones/make'
import { Unreadable } from '../../../scripts/danger-zones/read'
import type { Roads } from '../../../scripts/danger-zones/roads'
import type { MirrorIndex } from '../../screen/src/danger/file'
import { createGate } from './gate'
import type { Shelf } from './shelf'

/** The file of Lufop for the whole of Europe takes a few megabytes, once unpacked. */
const LARGEST_FILE = 10 * 2 ** 20
const LARGEST_UNPACKED = 40 * 2 ** 20
const DAY_MS = 86_400_000

const page = Bun.file(join(import.meta.dir, 'page.html'))
const pageHeaders = {
  'content-security-policy':
    "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
}
/** Any screen may read, wherever its page comes from. */
const open = { 'access-control-allow-origin': '*' }

const refuse = (status: number, problem: string) => Response.json({ problem }, { status })

type MirrorOptions = {
  port: number
  hostname: string
  /** Without one, nobody publishes. */
  token: string | null
  shelf: Shelf
  /** null as long as the map is not there. */
  roads(): Promise<Roads | null>
  /** When the State was last read, null if not since the start. */
  lastRefresh(): Date | null
}

export function startMirror({ port, hostname, token, shelf, roads, lastRefresh }: MirrorOptions) {
  const knock = token === null ? null : createGate(token)

  /** Reads the file of Lufop in the body, and puts it online when asked to. Refused, it leaves everything as it was. */
  async function receive(request: Request, publish: boolean) {
    if (!knock) return refuse(503, 'Publication fermée : le serveur n’a pas de jeton')
    const answer = knock(request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '')
    if (answer === 'locked') return refuse(429, 'Trop d’essais, revenez dans une heure')
    if (answer === 'wrong') return refuse(401, 'Jeton refusé')

    const { searchParams } = new URL(request.url)
    const bytes = Buffer.from(await request.arrayBuffer())
    const today = dayOf(new Date())
    let found: ReturnType<typeof fromLufop>
    try {
      found = fromLufop(searchParams.get('name') ?? '', bytes, searchParams.get('date') ?? today, LARGEST_UNPACKED)
    } catch (error) {
      if (!(error instanceof Unreadable)) console.error(error)
      return refuse(422, error instanceof Unreadable ? error.message : 'Fichier illisible')
    }
    const { source, cameras } = found
    const date = Date.parse(source.date)
    if (!(date <= Date.now() + DAY_MS)) return refuse(422, `Date du fichier impossible : ${source.date}`)
    const objection = shelf.objection(source, cameras.length)
    if (objection) return refuse(422, objection)
    if (!publish) return Response.json({ source: source.name, date: source.date, count: cameras.length })

    const map = await roads()
    if (!map) return refuse(503, 'La carte n’est pas encore prête, réessayez dans quelques minutes')
    const entry = await shelf.keep('lufop', await makeFile(found, map))
    console.log(`Publié : ${entry.source}, ${entry.date}, ${entry.count} zones`)
    return Response.json(entry)
  }

  return Bun.serve({
    port,
    hostname,
    maxRequestBodySize: LARGEST_FILE,
    routes: {
      '/': { GET: () => new Response(page, { headers: pageHeaders }) },
      '/health': { GET: () => Response.json({ ok: true, lastRefresh: lastRefresh() }) },
      '/index.json': {
        GET() {
          const index: MirrorIndex = { dangerZones: shelf.best() ?? undefined }
          return Response.json(index, { headers: { ...open, 'cache-control': 'no-cache' } })
        },
      },
      '/lufop/read': { POST: request => receive(request, false) },
      '/lufop/publish': { POST: request => receive(request, true) },
      '/:file': {
        GET({ params, headers }) {
          const copy = shelf.find(params.file)
          if (!copy) return new Response(null, { status: 404, headers: open })
          const packed = /\bgzip\b/.test(headers.get('accept-encoding') ?? '')
          return new Response(packed ? copy.packed : copy.plain, {
            headers: {
              ...open,
              ...(packed && { 'content-encoding': 'gzip' }),
              vary: 'accept-encoding',
              'content-type': 'application/json',
              'cache-control': 'public, max-age=31536000, immutable',
            },
          })
        },
      },
    },
    fetch: () => new Response(null, { status: 404 }),
  })
}
