import { rename } from 'node:fs/promises'

/** A program about to be run here: refused when it is not the very file its version was chosen for. */
export async function downloadProgram(url: string, path: string, sha256: string) {
  const program = await (await get(url)).bytes()
  const found = new Bun.CryptoHasher('sha256').update(program).digest('hex')
  if (found !== sha256) throw new Error(`${url} n’est pas le fichier attendu (sha256 ${found})`)
  await Bun.write(`${path}.part`, program)
  await rename(`${path}.part`, path)
}

/** An error page must never be taken for the data. */
export async function get(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} répond ${response.status}`)
  return response
}
