/**
 * Fetches what understands French on board, about 41 MB, once: `bun run scripts/fetch-dictation.ts`.
 * TinyASR (https://github.com/dkaraush/tinyasr, Apache 2.0), its French and German model, and Silero VAD (MIT).
 */
import { existsSync } from 'node:fs'
import { mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { get } from './download'

/** The first version under the Apache licence. */
const VERSION = 'ded454fb883c967cbb970a866170ada4b7f85fc9'
const SOURCE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${VERSION}`
/** Where each file comes from, and its SHA-256 once unpacked. */
const FILES = {
  'tinyasr.wasm': ['web/tinyasr.wasm', 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7'],
  'tinyasr-relaxed.wasm': ['web/tinyasr-relaxed.wasm', '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d'],
  'fr-de.tzf': ['models/fr-de.tzf.gz', '18d414e8063fc51930fde88790432d1072043f8a23962c494371471d3cdbb4dc'],
  'silero_vad.onnx': ['models/silero_vad.onnx.gz', 'f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31'],
  'LICENSE.txt': ['LICENSE', 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'],
} as const

const target = join(import.meta.dir, '../apps/screen/public/dictation')
await mkdir(target, { recursive: true })

for (const [name, [path, hash]] of Object.entries(FILES)) {
  const file = join(target, name)
  if (existsSync(file)) continue
  const response = await get(`${SOURCE}/${path}`)
  const received = await response.bytes()
  const bytes = path.endsWith('.gz') ? Bun.gunzipSync(received) : received
  if (new Bun.CryptoHasher('sha256').update(bytes).digest('hex') !== hash) throw new Error(`${path} n’est pas le fichier attendu`)
  await Bun.write(`${file}.part`, bytes)
  await rename(`${file}.part`, file)
  console.log(`${name} : ${(bytes.length / 1e6).toFixed(1)} Mo`)
}
console.log(`La dictée à bord est là : ${target}`)
