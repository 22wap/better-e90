import { isSignalKey } from '@e90/protocol'
import type { Engine } from '../engine/engine'
import type { Scenario } from './scenario'

type Ramp = { path: string; from: number; to: number; start: number; end: number }

export class ScenarioPlayer {
  private playing: { name: string; scenario: Scenario; startedAt: number; next: number; ramps: Ramp[] } | null = null

  constructor(
    private readonly engine: Engine,
    readonly scenarios: Readonly<Record<string, Scenario>>,
  ) {}

  get current() {
    return this.playing && { name: this.playing.name, elapsed: this.engine.time - this.playing.startedAt, duration: this.playing.scenario.duration }
  }

  /** Always replays from the initial car, so that a run looks the same every time. */
  play(name: string) {
    const scenario = this.scenarios[name]
    if (!scenario) throw new Error(`unknown scenario ${name}`)
    this.engine.reset()
    this.playing = { name, scenario, startedAt: this.engine.time, next: 0, ramps: [] }
  }

  stop() {
    this.playing = null
  }

  /** Call before each engine step. */
  advance() {
    const run = this.playing
    if (!run) return
    const elapsed = this.engine.time - run.startedAt
    for (let step = run.scenario.steps[run.next]; step && step.at <= elapsed; step = run.scenario.steps[++run.next]) {
      for (const [path, value] of Object.entries(step.inputs ?? {})) {
        run.ramps = run.ramps.filter(ramp => ramp.path !== path)
        const from = this.engine.getInput(path)
        if (step.over && typeof value === 'number' && typeof from === 'number')
          run.ramps.push({ path, from, to: value, start: step.at, end: step.at + step.over })
        else this.engine.setInput(path, value)
      }
      for (const [key, value] of Object.entries(step.force ?? {})) this.engine.force(signalKey(key), value)
      for (const key of step.release ?? []) this.engine.release(signalKey(key))
      if (step.command) this.engine.command(step.command.name, step.command.args)
    }
    run.ramps = run.ramps.filter(({ path, from, to, start, end }) => {
      const progress = Math.min(1, (elapsed - start) / (end - start))
      this.engine.setInput(path, from + (to - from) * progress)
      return progress < 1
    })
    if (elapsed < run.scenario.duration) return
    if (run.scenario.loop) this.play(run.name)
    else this.stop()
  }
}

function signalKey(key: string) {
  if (!isSignalKey(key)) throw new Error(`unknown signal ${key}`)
  return key
}
