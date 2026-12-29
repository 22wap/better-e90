import { existsSync } from 'node:fs'
import { join } from 'node:path'

const ROUTES = join(import.meta.dir, '../data/routing')

/** Starts the fake car, its control panel, the relay of the assistant and the screen. Ctrl+C stops them all. */
const run = (cwd: string, script: string) => Bun.spawn(['bun', 'run', script], { cwd, stdout: 'inherit', stderr: 'inherit' })

const processes = [run('apps/simulator', 'sim'), run('apps/simulator', 'web'), run('apps/assistant', 'dev'), run('apps/screen', 'dev')]
// Routing without network, once scripts/build-routes.ts has been run. The bench lives without it.
const routes = existsSync(ROUTES)
  ? [Bun.spawn(['engine/valhalla/bin/valhalla_service', 'valhalla.json', '2'], { cwd: ROUTES, stdout: 'ignore', stderr: 'inherit' })]
  : []
const stop = () => [...processes, ...routes].forEach(child => child.kill())
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('Banc d’essai : http://localhost:5173 (écran seul : http://localhost:5174)')

await Promise.race(processes.map(child => child.exited))
stop()
export {}
