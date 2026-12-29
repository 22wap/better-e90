/**
 * What the screen costs, on the same short trip each time: `bun run bench`, or `bun run bench <name>` to keep the figures
 * under that name and compare them with those of `before` (node_modules/.cache/bench).
 *
 * The page is the built one, in a Chromium whose processor is slowed down. There may be no graphics card here: the work given to
 * it is counted (pictures, draw calls, triangles) rather than timed. Only the head unit itself can tell the real frame rate.
 */
import { mkdir, readdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { devTools, open, retry, wait } from './dev-tools'
import { serve } from './site'
import { spy, type Counts } from './spy'

const SLOWDOWN = Number(process.env.BENCH_SLOWDOWN ?? 4)
/** Away from the test bench, and from another run of this one. */
const SIMULATOR_PORT = 20_000 + Math.floor(Math.random() * 20_000)
const SIZE = { width: 1920, height: 720 }

const screen = join(import.meta.dir, '..')
const root = join(screen, '../..')
const cache = join(root, 'node_modules/.cache/bench')
const site = join(cache, 'site')

const HOME = { name: 'Tour Eiffel', detail: 'Paris', longitude: 2.2945, latitude: 48.8584 }
const WORK = { name: 'Place de la République', detail: 'Paris', longitude: 2.3636, latitude: 48.8675 }
const saved = {
  home: HOME,
  work: WORK,
  tripProposal: 'off',
  startAnimation: true,
  buttons: {
    console1: { do: 'home' },
    console2: { do: 'plan' },
    console3: { do: 'open', app: 'media', view: null },
    console4: { do: 'open', app: 'data', view: null },
    console6: { do: 'goTo', place: 'work' },
    wheelNext: { do: 'none' },
    wheelPrevious: { do: 'none' },
    wheelPhone: { do: 'none' },
    wheelVoice: { do: 'open', app: 'settings', view: null },
  },
}

const chromium = async () => {
  if (process.env.CHROMIUM) return process.env.CHROMIUM
  const folder = join(homedir(), '.cache/ms-playwright')
  const version = (await readdir(folder)).filter(name => /^chromium-\d+$/.test(name)).sort().at(-1)
  return join(folder, version ?? '', 'chrome-linux64/chrome')
}

type Row = {
  phase: string
  /** Share of the main thread in use, in %, and what of it goes to scripts, then to style and layout. */
  busy: number
  script: number
  layout: number
  /** Pictures per second of each canvas. */
  map: number
  car: number
  /** For one picture. */
  draws: number
  /** Thousands, for one picture. */
  triangles: number
  uploads: number
  /** Tasks of more than 50 ms, and the longest, in ms. */
  late: number
  longest: number
  /** MB */
  heap: number
}

async function main(name: string) {
  await mkdir(cache, { recursive: true })
  await build({ root: screen, logLevel: 'warn', build: { outDir: site, emptyOutDir: true, copyPublicDir: false } })
  const assets = await Promise.all(
    (await readdir(join(site, 'assets'))).filter(file => file.endsWith('.js')).map(async file => {
      const bytes = await Bun.file(join(site, 'assets', file)).bytes()
      return { file, size: bytes.length, packed: Bun.gzipSync(bytes).length }
    }),
  )

  const page = serve(0, site, join(screen, 'public'))
  const profile = join(cache, 'profile')
  await rm(profile, { recursive: true, force: true })
  const simulator = Bun.spawn(['bun', 'run', 'src/main.ts'], {
    cwd: join(root, 'apps/simulator'),
    env: { ...process.env, SIMULATOR_PORT: String(SIMULATOR_PORT) },
    stdout: 'ignore',
    stderr: 'inherit',
  })
  const browser = Bun.spawn(
    [
      await chromium(),
      '--headless=new',
      '--no-first-run',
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
    const panel = await retry(() => open(`ws://localhost:${SIMULATOR_PORT}/control`), 'Le simulateur ne répond pas')
    const tell = (message: object) => panel.send(JSON.stringify(message))
    const input = (values: Record<string, unknown>) => Object.entries(values).forEach(([path, value]) => tell({ type: 'input', path, value }))
    const press = async (button: string) => {
      input({ [`controls.${button}`]: true })
      await wait(150)
      input({ [`controls.${button}`]: false })
    }

    const targets = await retry(async () => {
        const [port] = (await Bun.file(join(profile, 'DevToolsActivePort')).text()).split('\n')
        return (await fetch(`http://localhost:${port}/json`)).json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>
      }, 'Chromium ne répond pas')
    const tab = await devTools(targets.find(({ type }) => type === 'page')!.webSocketDebuggerUrl)
    await tab.send('Page.enable')
    await tab.send('Performance.enable')
    await tab.send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1, mobile: false })
    await tab.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `const __name = value => value; (${spy})(); localStorage.setItem('e90.preferences', ${JSON.stringify(JSON.stringify(saved))})`,
    })
    await tab.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN })

    const rows: Row[] = []
    const metrics = async () => {
      const { metrics } = await tab.send<{ metrics: { name: string; value: number }[] }>('Performance.getMetrics')
      return Object.fromEntries(metrics.map(({ name, value }) => [name, value])) as Record<string, number>
    }
    const counts = () => tab.run<Counts>('window.bench')

    async function measure(phase: string, seconds: number) {
      await tab.run('window.bench.longest = 0')
      const [from, drawnFrom] = [await metrics(), await counts()]
      await wait(seconds * 1000)
      const [to, drawn] = [await metrics(), await counts()]
      const elapsed = to.Timestamp! - from.Timestamp!
      const share = (...keys: string[]) => (100 * keys.reduce((sum, key) => sum + to[key]! - from[key]!, 0)) / elapsed
      const rate = (a: number, b = 0) => (a - b) / elapsed
      const total = ({ frames }: Counts) => Object.values(frames).reduce((sum, count) => sum + count, 0)
      const pictures = Math.max(1, total(drawn) - total(drawnFrom))
      rows.push({
        phase,
        busy: share('TaskDuration'),
        script: share('ScriptDuration'),
        layout: share('LayoutDuration', 'RecalcStyleDuration'),
        map: rate(drawn.frames.map ?? 0, drawnFrom.frames.map),
        car: rate(drawn.frames.car ?? 0, drawnFrom.frames.car),
        draws: (drawn.draws - drawnFrom.draws) / pictures,
        triangles: (drawn.triangles - drawnFrom.triangles) / pictures / 1000,
        uploads: rate(drawn.uploads, drawnFrom.uploads),
        late: drawn.late - drawnFrom.late,
        longest: drawn.longest,
        heap: to.JSHeapUsedSize! / 1e6,
      })
    }

    tell({ type: 'headUnit', action: { do: 'moveTo', longitude: HOME.longitude, latitude: HOME.latitude } })
    input({ 'body.remote': 'unlock' })
    await wait(500)
    input({ 'body.beltDriver': true, 'power.key': 'on' })
    await wait(1000)
    input({ 'power.key': 'start' })
    await wait(3000)

    const startedAt = performance.now()
    await tab.send('Page.navigate', { url: `http://localhost:${page.port}/?car=ws://localhost:${SIMULATOR_PORT}/car&device=ws://localhost:${SIMULATOR_PORT}/device` })
    await retry(() => tab.run(`if (!document.querySelector('.cockpit')) throw new Error('not yet')`), 'La page ne s’affiche pas')
    const mounted = performance.now() - startedAt
    await retry(() => tab.run(`if (!document.querySelector('.cockpit.revealed')) throw new Error('not yet')`), 'L’animation ne finit pas')
    const revealed = performance.now() - startedAt
    await wait(6000)

    await measure('garée', 8)
    for (const [button, app] of [['console4', 'données'], ['console3', 'musique']] as const) {
      await press(button)
      await wait(1500)
      await measure(app, 5)
    }
    await press('console1')
    await wait(1500)
    await press('console6')
    await wait(4000)
    input({ 'body.handbrake': false, 'drive.autoShift': true, 'drive.targetSpeed': 50, 'drive.autopilot': true })
    await measure('départ', 6)
    await wait(8000)
    await measure('guidée à 50', 12)
    await press('console4')
    await wait(1500)
    await measure('données en roulant', 6)
    await press('console1')
    await wait(2000)
    input({ 'drive.targetSpeed': 0 })
    await measure('freinage, retour voiture', 10)
    await wait(2000)
    await measure('à l’arrêt en route', 6)
    const picture = await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' })
    await Bun.write(join(cache, `${name}.png`), Buffer.from(picture.data, 'base64'))

    const result = { name, date: new Date().toISOString(), slowdown: SLOWDOWN, mounted, revealed, assets, rows }
    await Bun.write(join(cache, `${name}.json`), JSON.stringify(result, null, 2))
    report(result, await Bun.file(join(cache, 'before.json')).json().catch(() => null))
  } finally {
    browser.kill()
    simulator.kill()
    await page.stop(true)
  }
}

type Result = { name: string; mounted: number; revealed: number; assets: { file: string; size: number; packed: number }[]; rows: Row[] }

function report(now: Result, before: Result | null) {
  const compared = before && before.name !== now.name ? before : null
  const round = (value: number) => (Math.abs(value) < 10 ? value.toFixed(1) : value.toFixed(0))
  const cell = (value: number, old?: number) => (old === undefined || round(old) === round(value) ? round(value) : `${round(old)} → ${round(value)}`)
  const total = ({ assets }: Result) => assets.reduce((sum, { packed }) => sum + packed, 0) / 1000
  console.log(`Processeur ralenti ${SLOWDOWN} fois`)
  console.log(`Première image : ${cell(now.mounted, compared?.mounted)} ms, fin de l’animation : ${cell(now.revealed, compared?.revealed)} ms`)
  console.log(`Code : ${cell(total(now), compared ? total(compared) : undefined)} ko compressés`)
  console.table(
    Object.fromEntries(
      now.rows.map(({ phase, ...values }) => {
        const old = compared?.rows.find(row => row.phase === phase)
        return [phase, Object.fromEntries(Object.entries(values).map(([key, value]) => [key, cell(value, old?.[key as keyof typeof values])]))]
      }),
    ),
  )
}

await main(process.argv[2] ?? 'now')
process.exit(0)
