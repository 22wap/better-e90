/**
 * What the screen costs, on the same short trip each time.
 *
 *   bun run bench [name]                 keep the figures under that name, compare them with those of `before`
 *     --phases garée,musique             only these (part of a name is enough); `mémoire`, 4 min, only runs when asked for
 *     --passes 3                         as many whole trips, each in a new browser: median, and spread taken into account
 *     --against after                    compare with something else than `before`
 *     --code 9785f1e                     the code of a commit rather than the present one
 *   bun run bench --compare before,after no run, only the table, in Markdown
 *
 * The page is the built one, in a Chromium whose processor is slowed down. There may be no graphics card here: the work given to
 * it is counted (pictures, draw calls, triangles) rather than timed. Only the head unit itself can tell the real frame rate: see `trial/`.
 */
import { mkdir, readdir, rm } from 'node:fs/promises'
import { availableParallelism, homedir, loadavg } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { build } from 'vite'
import type { SimulatorMessage } from '../../simulator/src/server/control'
import { codeAt } from './code'
import { devTools, open, retry, wait } from './dev-tools'
import { watchPace } from './pace'
import { median, merge, report, width, type Result } from './report'
import { serve } from './site'
import { spy } from './spy'
import type { Recording } from './trial/recording'
import { choosePhases, createTrip, saved, SIZE } from './trip'

const SLOWDOWN = Number(process.env.BENCH_SLOWDOWN ?? 4)

const screen = join(import.meta.dir, '..')
const root = join(screen, '../..')
const cache = join(root, 'node_modules/.cache/bench')
const site = join(cache, 'site')

const chromium = async () => {
  if (process.env.CHROMIUM) return process.env.CHROMIUM
  const folder = join(homedir(), '.cache/ms-playwright')
  const version = (await readdir(folder)).filter(name => /^chromium-\d+$/.test(name)).sort().at(-1)
  return join(folder, version ?? '', 'chrome-linux64/chrome')
}

/** One whole trip, in a browser and a car that have never been used. */
async function pass(simulatorFolder: string, words: string | undefined, picture: string) {
  /** Away from the test bench, and from another run of this one. */
  const port = 20_000 + Math.floor(Math.random() * 20_000)
  const { route } = (await Bun.file(join(import.meta.dir, 'trial/recording.json')).json()) as Recording
  const page = serve([site, join(screen, 'public')], { '/route': route })
  const profile = join(cache, 'profile')
  await rm(profile, { recursive: true, force: true })
  const simulator = Bun.spawn(['bun', 'run', 'src/main.ts'], {
    cwd: simulatorFolder,
    env: { ...process.env, SIMULATOR_PORT: String(port) },
    stdout: 'ignore',
    stderr: 'inherit',
  })
  const browser = Bun.spawn(
    [
      await chromium(),
      '--headless=new',
      '--no-first-run',
      // Otherwise a machine without a keyring keeps the first page waiting for 25 s.
      '--password-store=basic',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      `--window-size=${SIZE.width},${SIZE.height}`,
      'about:blank',
    ],
    { stdout: 'ignore', stderr: 'ignore' },
  )

  try {
    const panel = await retry(() => open(`ws://localhost:${port}/control`), 'Le simulateur ne répond pas')
    panel.onmessage = ({ data }) => {
      const message = JSON.parse(String(data)) as SimulatorMessage
      if (message.type === 'error') console.error(`  simulateur : ${message.message}`)
    }
    const targets = await retry(async () => {
      const [port] = (await Bun.file(join(profile, 'DevToolsActivePort')).text()).split('\n')
      return (await fetch(`http://localhost:${port}/json`)).json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>
    }, 'Chromium ne répond pas')
    const tab = await devTools(targets.find(({ type }) => type === 'page')!.webSocketDebuggerUrl)
    const trip = createTrip(message => panel.send(JSON.stringify(message)), tab)
    const wanted = choosePhases(trip.phases, words)

    await tab.send('Page.enable')
    await tab.send('Performance.enable', { timeDomain: 'threadTicks' })
    await tab.send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1, mobile: false })
    await tab.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `const __name = value => value; (${spy})((${watchPace})()); localStorage.setItem('e90.preferences', ${JSON.stringify(JSON.stringify(saved))})`,
    })
    await tab.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN })
    await trip.start()

    const startedAt = performance.now()
    await tab.send('Page.navigate', { url: `http://localhost:${page.port}/?car=ws://localhost:${port}/car&device=ws://localhost:${port}/device&routes=http://localhost:${page.port}` })
    await retry(() => tab.run(`if (!document.querySelector('.cockpit')) throw new Error('not yet')`), 'La page ne s’affiche pas')
    const mounted = performance.now() - startedAt
    await retry(() => tab.run(`if (!document.querySelector('.cockpit.revealed')) throw new Error('not yet')`), 'L’animation ne finit pas')
    const revealed = performance.now() - startedAt
    await wait(6000)

    const rows = await trip.run(wanted, phase => console.error(`  ${phase}`))
    const { data } = await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' })
    await Bun.write(picture, Buffer.from(data, 'base64'))
    return { mounted, revealed, rows }
  } finally {
    browser.kill()
    simulator.kill()
    await Promise.all([browser.exited, simulator.exited, page.stop(true)])
  }
}

const read = async (name: string): Promise<Result> => {
  const file = Bun.file(join(cache, `${name}.json`))
  if (!(await file.exists())) throw new Error(`Pas de mesure « ${name} » dans ${cache}`)
  return file.json()
}

async function measure(name: string, options: { phases?: string; passes: number; code?: string }): Promise<Result> {
  await mkdir(cache, { recursive: true })
  const code = options.code ? await codeAt(root, options.code) : null
  try {
    const source = code?.folder ?? root
    await build({ root: join(source, 'apps/screen'), logLevel: 'warn', build: { outDir: site, emptyOutDir: true, copyPublicDir: false } })
    const assets = await Promise.all(
      (await readdir(join(site, 'assets'))).filter(file => file.endsWith('.js')).map(async file => {
        const bytes = await Bun.file(join(site, 'assets', file)).bytes()
        return { file, size: bytes.length, packed: Bun.gzipSync(bytes).length }
      }),
    )
    const passes = []
    const load = loadavg()[0]! / availableParallelism()
    for (let number = 1; number <= options.passes; number++) {
      console.error(`Passe ${number} sur ${options.passes}`)
      passes.push(await pass(join(source, 'apps/simulator'), options.phases, join(cache, `${name}.png`)))
    }
    const result: Result = {
      name,
      date: new Date().toISOString(),
      slowdown: SLOWDOWN,
      code: options.code,
      passes: passes.length,
      load,
      mounted: median(passes.map(({ mounted }) => mounted)),
      revealed: median(passes.map(({ revealed }) => revealed)),
      assets,
      rows: merge(passes.map(({ rows }) => rows), median),
      spread: merge(passes.map(({ rows }) => rows), width),
    }
    await Bun.write(join(cache, `${name}.json`), JSON.stringify(result, null, 2))
    return result
  } finally {
    await code?.remove()
  }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    phases: { type: 'string' },
    passes: { type: 'string', default: '1' },
    against: { type: 'string', default: 'before' },
    code: { type: 'string' },
    compare: { type: 'string' },
  },
})
if (values.compare) {
  const [before, after] = await Promise.all(values.compare.split(',').map(read))
  console.log(report(after!, before!))
} else {
  const name = positionals[0] ?? 'now'
  const now = await measure(name, { phases: values.phases, passes: Number(values.passes), code: values.code })
  console.log(report(now, name === values.against ? null : await read(values.against).catch(() => null)))
}
process.exit(0)
