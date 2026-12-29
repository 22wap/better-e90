import type { Counts } from './spy'
import type { Pace } from './pace'
import { wait, type DevTools } from './dev-tools'
import type { Row } from './report'

const HOME = { name: 'Tour Eiffel', detail: 'Paris', longitude: 2.2945, latitude: 48.8584 }
const WORK = { name: 'Place de la République', detail: 'Paris', longitude: 2.3636, latitude: 48.8675 }
export const SIZE = { width: 1920, height: 720 }
export const saved = {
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

/** Time for a page or a placement to settle, in ms, and the stretch measured for a change on its own, in seconds. */
const SETTLE = 2000
const CHANGE = 1.5
/** Pictures under which an average says nothing. */
const ENOUGH = 10

type Road = 'parked' | 'leaving' | 'rolling' | 'stopped'
type View = 'home' | 'données' | 'musique' | 'réglages' | 'plan'

export function createTrip(tell: (message: object) => void, tab: DevTools) {
  const rows: Row[] = []
  let road: Road = 'parked'
  let view: View = 'home'
  let guided = false
  let light = false

  const input = (values: Record<string, unknown>) => Object.entries(values).forEach(([path, value]) => tell({ type: 'input', path, value }))
  async function press(button: string) {
    input({ [`controls.${button}`]: true })
    await wait(150)
    input({ [`controls.${button}`]: false })
  }

  /** A real finger, seen by the page as such. */
  async function touch(selector: string, across = 0.5) {
    const [x, y] = await tab.run<[number, number]>(`(() => {
      const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
      return [box.x + box.width * ${across}, box.y + box.height / 2]
    })()`)
    await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await wait(60)
    await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const shown: Record<View, string> = {
    home: '.places button:nth-of-type(1).current',
    musique: '.places button:nth-of-type(2).current',
    données: '.places button:nth-of-type(3).current',
    réglages: '.places button:nth-of-type(4).current',
    plan: '.home.plan',
  }
  const place = (rank: number) => `.places button:nth-of-type(${rank})`

  async function metrics() {
    const { metrics } = await tab.send<{ metrics: { name: string; value: number }[] }>('Performance.getMetrics')
    return Object.fromEntries(metrics.map(({ name, value }) => [name, value])) as Record<string, number>
  }

  /** `change`, when there is one, happens at the start of the stretch. */
  async function measure(phase: string, seconds: number, change?: () => Promise<unknown>) {
    const id = JSON.stringify(phase)
    const from = await metrics()
    const before = await tab.run<Counts>(`window.bench.pace.begin(${id}), window.bench.counts`)
    await Promise.all([change?.(), wait(seconds * 1000)])
    const to = await metrics()
    const [counts, pace] = await tab.run<[Counts, Pace]>(`Promise.all([structuredClone(window.bench.counts), window.bench.pace.end(${id})])`)
    const elapsed = to.Timestamp! - from.Timestamp!
    const share = (...keys: string[]) => (100 * keys.reduce((sum, key) => sum + to[key]! - from[key]!, 0)) / elapsed
    const since = (canvas: 'map' | 'car') => {
      const [now, then] = [counts[canvas], before[canvas]]
      return { pictures: now.pictures - then.pictures, draws: now.draws - then.draws, triangles: now.triangles - then.triangles }
    }
    const [map, car] = [since('map'), since('car')]
    const pictures = Math.max(1, map.pictures + car.pictures)
    const row: Row = {
      phase,
      busy: share('TaskDuration'),
      script: share('ScriptDuration'),
      layout: share('LayoutDuration', 'RecalcStyleDuration'),
      map: map.pictures / elapsed,
      car: car.pictures / elapsed,
      draws: (map.draws + car.draws) / pictures,
      triangles: (map.triangles + car.triangles) / pictures / 1000,
      uploads: (counts.uploads - before.uploads) / elapsed,
      late: pace.late,
      longest: pace.longest,
      heap: to.JSHeapUsedSize! / 1e6,
    }
    if (map.pictures >= ENOUGH) Object.assign(row, { mapDraws: map.draws / map.pictures, mapTriangles: map.triangles / map.pictures / 1000 })
    if (car.pictures >= ENOUGH) Object.assign(row, { carDraws: car.draws / car.pictures, carTriangles: car.triangles / car.pictures / 1000 })
    if (light) {
      row.missed = (100 * pace.missed) / (pace.missed + pace.ready)
      row.gap = pace.gap
    }
    if (pace.answer !== null) row.answer = pace.answer
    rows.push(row)
  }

  /** What stays once the garbage is gone. */
  async function weigh(phase: string) {
    await tab.send('HeapProfiler.collectGarbage')
    const { JSHeapUsedSize, Nodes } = await metrics()
    rows.push({ phase, kept: JSHeapUsedSize! / 1e6, nodes: Nodes!, held: await tab.run<number>('window.bench.counts.held') })
  }

  async function show(next: View) {
    if (view === next) return
    if (next === 'plan') await press('console2')
    else if (next === 'réglages') await touch(place(4))
    else await press({ home: 'console1', musique: 'console3', données: 'console4' }[next])
    view = next
    await wait(SETTLE)
  }

  async function guide() {
    if (guided) return
    await show('home')
    await press('console6')
    guided = true
    await wait(4000)
  }
  async function lighten() {
    await tab.send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1 / 4, mobile: false })
    await wait(500)
    await tab.run('window.bench.lighten()')
  }
  const leave = () => input({ 'drive.handbrake': false, 'drive.autoShift': true, 'drive.targetSpeed': 50, 'drive.autopilot': true })
  const brake = () => input({ 'drive.targetSpeed': 0 })

  async function bring(next: Road) {
    if (road === next) return
    if (next === 'rolling') {
      if (road !== 'leaving') {
        await guide()
        leave()
        await wait(6000)
      }
      await wait(8000)
    } else if (next === 'stopped') {
      await bring('rolling')
      await show('home')
      brake()
      await wait(12_000)
    } else throw new Error(`Le trajet ne revient pas en arrière (${road} → ${next})`)
    road = next
  }

  /**
   * In the order of the trip. `from`: where the car must be.
   * `light`: nothing is drawn from there on, only asked. Without a graphics card a picture takes half a second and hides everything
   * else: this is the only way to see whether the page itself keeps up with the display.
   */
  const phases: Record<string, { from: Road; light?: true; optional?: true; run(): Promise<unknown> }> = {
    garée: { from: 'parked', run: () => show('home').then(() => measure('garée', 8)) },
    'première ouverture données': { from: 'parked', run: () => open('première ouverture données', 'données', () => press('console4')) },
    données: { from: 'parked', run: () => show('données').then(() => measure('données', 5)) },
    'première ouverture musique': { from: 'parked', run: () => open('première ouverture musique', 'musique', () => press('console3')) },
    musique: { from: 'parked', run: () => show('musique').then(() => measure('musique', 5)) },
    départ: {
      from: 'parked',
      async run() {
        await guide()
        leave()
        await measure('départ', 6)
        road = 'leaving'
      },
    },
    'guidée à 50': { from: 'rolling', run: () => show('home').then(() => measure('guidée à 50', 12)) },
    'données en roulant': { from: 'rolling', run: () => show('données').then(() => measure('données en roulant', 6)) },
    'freinage, retour voiture': {
      from: 'rolling',
      async run() {
        await show('home')
        brake()
        await measure('freinage, retour voiture', 10)
        await wait(2000)
        road = 'stopped'
      },
    },
    'à l’arrêt en route': { from: 'stopped', run: () => show('home').then(() => measure('à l’arrêt en route', 6)) },
    'toucher données': { from: 'stopped', light: true, run: () => open('toucher données', 'données', () => touch(place(3))) },
    'toucher musique': { from: 'stopped', light: true, run: () => open('toucher musique', 'musique', () => touch(place(2))) },
    'toucher réglages': { from: 'stopped', light: true, run: () => open('toucher réglages', 'réglages', () => touch(place(4))) },
    'toucher accueil': {
      from: 'stopped',
      light: true,
      async run() {
        await show('réglages')
        await measure('toucher accueil', CHANGE, () => touch(place(1)))
        view = 'home'
      },
    },
    'toucher plan': { from: 'stopped', light: true, run: () => open('toucher plan', 'plan', () => touch('.maplibregl-canvas', 0.8)) },
    'quitter plan': {
      from: 'stopped',
      light: true,
      async run() {
        await show('plan')
        await measure('quitter plan', CHANGE, () => press('console1'))
        view = 'home'
      },
    },
    'passage garée': {
      from: 'stopped',
      light: true,
      async run() {
        await show('home')
        input({ 'drive.handbrake': true })
        await arrive('passage garée', 'showroom')
      },
    },
    'passage en route': {
      from: 'stopped',
      light: true,
      async run() {
        await show('home')
        await guide()
        leave()
        await arrive('passage en route', 'drive')
        road = 'leaving'
      },
    },
    'guidée, sans dessin': { from: 'rolling', light: true, run: () => show('home').then(() => measure('guidée, sans dessin', 8)) },
    'toucher mesures': {
      from: 'rolling',
      light: true,
      async run() {
        await show('home')
        await measure('toucher mesures', CHANGE, () => touch('.home .ground'))
        await touch('.home .ground')
      },
    },
    'passage à l’arrêt': {
      from: 'rolling',
      light: true,
      async run() {
        await show('home')
        brake()
        await arrive('passage à l’arrêt', 'split')
        road = 'stopped'
      },
    },
    'contact coupé': {
      from: 'stopped',
      light: true,
      async run() {
        await show('home')
        input({ 'drive.handbrake': true, 'power.key': 'out' })
        await tab.run(`window.bench.until('.light.dark')`)
        await wait(SETTLE)
        await measure('contact coupé', 5)
        let answer = 0
        await measure('retour du contact', 3, async () => {
          const lit = tab.run(`window.bench.until('.light:not(.dark)')`)
          const from = performance.now()
          input({ 'power.key': 'on' })
          await lit
          answer = performance.now() - from
        })
        rows.at(-1)!.answer = answer
        input({ 'power.key': 'start' })
        await wait(3000)
      },
    },
    mémoire: {
      from: 'rolling',
      light: true,
      optional: true,
      async run() {
        await show('home')
        await weigh('mémoire au départ')
        // Twelve minutes of road in three.
        tell({ type: 'pace', factor: 4 })
        for (let round = 0; round < 6; round++) {
          await wait(20_000)
          for (const next of ['données', 'musique', 'réglages', 'home'] as const) await show(next)
        }
        tell({ type: 'pace', factor: 1 })
        await wait(5000)
        await weigh('mémoire après 12 min')
      },
    },
  }

  /** The home changes its placement by itself: from its first picture on. */
  async function arrive(phase: string, mode: 'showroom' | 'split' | 'drive') {
    await tab.run(`window.bench.until('.home.${mode}')`)
    await measure(phase, CHANGE)
    await wait(1000)
  }

  async function open(phase: string, next: View, change: () => Promise<unknown>) {
    await show('home')
    await measure(phase, CHANGE, change)
    await tab.run(`window.bench.until('${shown[next]}')`)
    view = next
    await wait(500)
  }

  return {
    /** Wakes the car up and starts it, before the page opens. */
    async start() {
      tell({ type: 'headUnit', action: { do: 'moveTo', longitude: HOME.longitude, latitude: HOME.latitude } })
      input({ 'body.remote': 'unlock' })
      await wait(500)
      input({ 'body.beltDriver': true, 'power.key': 'on' })
      await wait(1000)
      input({ 'power.key': 'start' })
      await wait(3000)
    },
    async run(chosen: readonly string[], done: (phase: string) => void) {
      for (const phase of chosen) {
        const { from, light: wanted, run } = phases[phase]!
        try {
          await bring(from)
          if (wanted && !light) {
            light = true
            await lighten()
            await wait(1000)
          }
          await run()
          done(phase)
        } catch (error) {
          // An older code may lack the page or the state: the rest is still worth having.
          done(`${phase} : ${(error as Error).message.split('\n')[0]}`)
        }
      }
      return rows
    },
    phases,
  }
}

const strip = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace('’', "'").toLowerCase()

/** The phases to run: all but the long ones, or those whose name holds one of the words. */
export function choosePhases(phases: Record<string, { optional?: true }>, words: string | undefined) {
  const names = Object.keys(phases)
  if (!words) return names.filter(name => !phases[name]!.optional)
  const wanted = words.split(',').map(word => strip(word.trim()))
  // The whole name wins: « données » alone does not mean « données en roulant ».
  const exact = new Set(wanted.filter(word => names.some(name => strip(name) === word)))
  const chosen = names.filter(name => wanted.some(word => (exact.has(word) ? strip(name) === word : strip(name).includes(word))))
  if (!chosen.length) throw new Error(`Aucune phase ne correspond à « ${words} ». Il y a : ${names.join(', ')}`)
  return chosen
}
