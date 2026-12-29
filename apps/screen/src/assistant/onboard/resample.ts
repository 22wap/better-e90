import { ASSISTANT_SAMPLE_RATE } from '@e90/protocol'
import { SAMPLE_RATE } from './tinyasr'

const STEP = ASSISTANT_SAMPLE_RATE / SAMPLE_RATE
const TAPS = 32
/** Of the samples coming in: what is above would fold back onto the voice. */
const CUTOFF = 7400 / ASSISTANT_SAMPLE_RATE

/** A low-pass filter, for a sample that falls `shift` after the middle one. */
function filterAt(shift: number) {
  const taps = Float32Array.from({ length: TAPS }, (_, i) => {
    const at = i - TAPS / 2 + 1 - shift
    const wave = at === 0 ? 2 * CUTOFF : Math.sin(2 * Math.PI * CUTOFF * at) / (Math.PI * at)
    return wave * (0.5 + 0.5 * Math.cos((2 * Math.PI * at) / TAPS))
  })
  const sum = taps.reduce((total, tap) => total + tap, 0)
  return taps.map(tap => tap / sum / 0x8000)
}

/** From the 16-bit sound of the microphone to what the engine listens to. Keeps what the next piece needs. */
export function createResampler() {
  const filters = [filterAt(0), filterAt(0.5)]
  let kept = new Int16Array(TAPS)
  let at = 0

  return (sound: Int16Array) => {
    const input = new Int16Array(kept.length + sound.length)
    input.set(kept)
    input.set(sound, kept.length)
    const output = new Float32Array(Math.max(0, Math.ceil((input.length - TAPS + 1 - at) / STEP)))
    for (let i = 0; i < output.length; i++, at += STEP) {
      const from = Math.floor(at)
      const taps = filters[at === from ? 0 : 1]!
      let sum = 0
      for (let tap = 0; tap < TAPS; tap++) sum += input[from + tap]! * taps[tap]!
      output[i] = sum
    }
    const used = Math.min(Math.floor(at), input.length)
    kept = input.slice(used)
    at -= used
    return output
  }
}
