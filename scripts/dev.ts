import { existsSync } from 'node:fs'
import { join } from 'node:path'

const ROUTES = join(import.meta.dir, '../data/routing')

/** Only this machine is served. `--lan` opens the bench to the whole network, and with it the OpenAI key of the assistant. */
const lan = process.argv.includes('--lan')
const env = { ...process.env, ...(lan && { HOST: '0.0.0.0' }) }

/** Starts the fake car, its control panel, the relay of the assistant and the screen. Ctrl+C stops them all. */
const run = (cwd: string, script: string) => Bun.spawn(['bun', 'run', script], { cwd, env, stdout: 'inherit', stderr: 'inherit' })

/** Routing without network, once scripts/build-routes.ts has been run. The bench lives without it. */
async function serveRoutes() {
  const config = await Bun.file(join(ROUTES, 'valhalla.json')).text()
  await Bun.write(join(ROUTES, 'served.json'), lan ? config.replace('tcp://127.0.0.1:', 'tcp://*:') : config)
  return Bun.spawn(['engine/valhalla/bin/valhalla_service', 'served.json', '2'], { cwd: ROUTES, stdout: 'ignore', stderr: 'inherit' })
}

const processes = [run('apps/simulator', 'sim'), run('apps/simulator', 'web'), run('apps/assistant', 'dev'), run('apps/screen', 'dev')]
const routes = existsSync(ROUTES) ? [await serveRoutes()] : []
const stop = () => [...processes, ...routes].forEach(child => child.kill())
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('Banc d’essai : http://localhost:5173 (écran seul : http://localhost:5174)')

await Promise.race(processes.map(child => child.exited))
stop()
export {}
