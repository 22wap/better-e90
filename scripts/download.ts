import { $ } from 'bun'
import { rename } from 'node:fs/promises'

/** A program about to be run here: refused when it is not the very file its version was chosen for. */
export async function downloadProgram(url: string, path: string, sha256: string) {
  await $`curl -fsSL -o ${path}.part ${url}`
  const found = new Bun.CryptoHasher('sha256').update(await Bun.file(`${path}.part`).arrayBuffer()).digest('hex')
  if (found !== sha256) throw new Error(`${url} n’est pas le fichier attendu (sha256 ${found})`)
  await rename(`${path}.part`, path)
}

/** An error page must never be taken for the data. */
export async function get(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} répond ${response.status}`)
  return response
}
