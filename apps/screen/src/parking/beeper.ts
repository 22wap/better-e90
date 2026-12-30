import type { Beep, End } from './beeps'

/** Hz. Both make whole waves in `LOOP`. */
const PITCHES: Record<End, number> = { rear: 880, front: 1320 }
/** Loudness of each harmonic: soft, but heard over an engine. */
const HARMONICS = [1, 0.2, 0.06]
/** At full volume. Leaves room for the voice of the assistant. */
const LOUDEST = 0.6

/** Seconds. */
export const BEEP = 0.07
const ATTACK = 0.012
const RELEASE = 0.025
const LOOP = 0.05
const LONGEST_PERIOD = 1
/** What starts within this time is already on its way to the speakers: it is left alone. */
const MARGIN = 0.03
/** Silence before the audio output is put to sleep. Longer than any period and than the sample. */
const LINGER = 2

const SAMPLE: Beep = { end: 'rear', period: 0.26, pan: 0 }
const SAMPLE_COUNT = 3

/** The ear counts in ratios: half way sounds half as loud. */
export const gainOf = (volume: number) => LOUDEST * (Math.min(100, Math.max(0, volume)) / 100) ** 2

const rounded = (ratio: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, ratio)))) / 2
const FADE_OUT = Array.from({ length: 33 }, (_, i) => rounded(1 - i / 32))

function record(context: BaseAudioContext, end: End, seconds: number, loudness: (time: number) => number) {
  const { sampleRate } = context
  const buffer = context.createBuffer(1, Math.round(seconds * sampleRate), sampleRate)
  const samples = buffer.getChannelData(0)
  const loudest = HARMONICS.reduce((sum, level) => sum + level, 0)
  for (let i = 0; i < samples.length; i++) {
    const level = loudness(i / sampleRate)
    if (!level) continue
    const angle = (2 * Math.PI * PITCHES[end] * i) / sampleRate
    samples[i] = (level * HARMONICS.reduce((sum, harmonic, n) => sum + harmonic * Math.sin(angle * (n + 1)), 0)) / loudest
  }
  return buffer
}

/** One beep, then silence: looped, its length is the rhythm. */
const recordBeat = (context: BaseAudioContext, end: End) =>
  record(context, end, LONGEST_PERIOD, time => rounded(time / ATTACK) * rounded((BEEP - time) / RELEASE))
/** The attack, then the part to loop. */
const recordTone = (context: BaseAudioContext, end: End) => record(context, end, 2 * LOOP, time => rounded(time / ATTACK))

type Playing = { beep: Beep; count: number; source: AudioBufferSourceNode; fade: GainNode; start: number }

/** Beeps kept by the audio clock alone: one looped recording, replaced between two beeps when the rhythm changes. */
export function createBeat(context: BaseAudioContext, output: AudioNode) {
  const beats = { rear: recordBeat(context, 'rear'), front: recordBeat(context, 'front') }
  const tones = { rear: recordTone(context, 'rear'), front: recordTone(context, 'front') }
  const panner = context.createStereoPanner()
  panner.connect(output)
  let pan = 0
  let playing: Playing | null = null
  /** When the last beep started. A tone counts as one that ends with it. */
  let lastBeat = -Infinity

  /** What is heard at `at` ends as it should, what is not yet heard never is. */
  function stop({ beep, count, source, fade, start }: Playing, at: number) {
    if (start > at) return source.stop()
    if (!beep.period) {
      fade.gain.setValueCurveAtTime(FADE_OUT, at, RELEASE)
      source.stop(at + RELEASE)
      lastBeat = at + RELEASE - BEEP
      return
    }
    lastBeat = start + Math.min(count - 1, Math.floor((at - start) / beep.period)) * beep.period
    source.stop(Math.max(at, lastBeat + BEEP))
  }

  return {
    /** Takes the place of what was playing. null: silence. */
    play(beep: Beep | null, count = Infinity) {
      if (beep && beep.pan !== pan) panner.pan.setTargetAtTime((pan = beep.pan), context.currentTime, 0.01)
      if (beep && playing && playing.count === Infinity && count === Infinity && playing.beep.end === beep.end && playing.beep.period === beep.period) return
      const at = context.currentTime + MARGIN
      if (playing) stop(playing, at)
      playing = null
      if (!beep) return

      const source = context.createBufferSource()
      const fade = context.createGain()
      source.connect(fade).connect(panner)
      source.loop = true
      if (beep.period) {
        source.buffer = beats[beep.end]
        source.loopEnd = Math.round(beep.period * context.sampleRate) / context.sampleRate
      } else {
        source.buffer = tones[beep.end]
        source.loopStart = LOOP
        source.loopEnd = 2 * LOOP
      }
      const start = Math.max(at, lastBeat + (beep.period || BEEP))
      source.start(start)
      if (count < Infinity) source.stop(start + (count - 1) * beep.period + BEEP)
      playing = { beep, count, source, fade, start }
    },
    /** The clock stops: the last beep will be long gone when it starts again. */
    forget() {
      playing = null
      lastBeat = -Infinity
    },
  }
}

const TOUCHES = ['pointerup', 'touchend', 'keydown'] as const

function createBeeper() {
  const context = new AudioContext({ latencyHint: 'interactive' })
  const loudness = context.createGain()
  loudness.gain.value = 0
  loudness.connect(context.destination)
  const beat = createBeat(context, loudness)
  let gain = 0
  let wanted: Beep | null = null
  let sampleWanted = false
  /** Lasts as long as the silence before the sleep: the audio clock tells the time, no timer does. */
  let rest: ConstantSourceNode | null = null

  // Refused until the driver has touched the screen once: it stays pending, or fails, and the next touch asks again.
  const wake = () => void context.resume().catch(() => {})

  function sleepLater() {
    const next = (rest = context.createConstantSource())
    next.offset.value = 0
    next.connect(loudness)
    next.start()
    next.stop(context.currentTime + LINGER)
    next.onended = () => {
      next.disconnect()
      if (rest !== next) return
      rest = null
      beat.forget()
      void context.suspend()
    }
  }

  /** Only on a running clock: on a stopped one, everything asked for meanwhile would start at once. */
  function apply() {
    if (context.state !== 'running') return
    if (wanted) {
      rest = null
      beat.play(wanted)
    } else {
      beat.play(sampleWanted ? SAMPLE : null, SAMPLE_COUNT)
      sleepLater()
    }
    sampleWanted = false
  }

  function start() {
    // Even when running: it may be on its way to sleep.
    wake()
    if (context.state !== 'running') for (const touch of TOUCHES) window.addEventListener(touch, wake)
    apply()
  }

  context.onstatechange = () => {
    if (context.state !== 'running') return
    for (const touch of TOUCHES) window.removeEventListener(touch, wake)
    apply()
  }

  function setVolume(volume: number) {
    if (gainOf(volume) !== gain) loudness.gain.setTargetAtTime((gain = gainOf(volume)), context.currentTime, 0.01)
  }

  return {
    play(beep: Beep | null, volume: number) {
      setVolume(volume)
      const wasSilent = !wanted
      if (!beep && wasSilent) return
      wanted = beep
      if (wasSilent) start()
      else apply()
    },
    sample(volume: number) {
      setVolume(volume)
      // The real beeps are the better sample.
      if (wanted) return
      sampleWanted = true
      start()
    },
  }
}

let beeper: ReturnType<typeof createBeeper> | undefined

/** null: silence. `volume`: 0..100. Nothing exists before the first beep. */
export function playBeep(beep: Beep | null, volume: number) {
  if (beep) beeper ??= createBeeper()
  beeper?.play(beep, volume)
}

/** A few beeps to hear how loud they are. A call during a sample replaces it. `volume`: 0..100. */
export function playSample(volume: number) {
  beeper ??= createBeeper()
  beeper.sample(volume)
}
