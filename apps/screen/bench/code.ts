import { mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { $ } from 'bun'

/** The code as it was at a commit, in a folder of its own, on the packages installed here. */
export async function codeAt(root: string, commit: string) {
  const folder = join(tmpdir(), `e90-bench-${process.pid}`)
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder)
  await $`git -C ${root} archive ${commit} | tar -x -C ${folder}`
  await $`ln -s ${join(root, 'node_modules')} ${join(folder, 'node_modules')}`
  // Relative links: they lead to the packages above, and to the protocol of that commit.
  for (const app of ['apps/screen', 'apps/simulator']) {
    await $`mkdir ${join(folder, app, 'node_modules')}`
    await $`cp -a ${{ raw: `${join(root, app, 'node_modules')}/[!.]*` }} ${join(folder, app, 'node_modules')}`
  }
  return { folder, remove: () => rm(folder, { recursive: true, force: true }) }
}
