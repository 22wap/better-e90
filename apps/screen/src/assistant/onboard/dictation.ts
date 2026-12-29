import { SAMPLE_RATE, type Recognizer, type Word } from './tinyasr'

/** short: enough after an order. long: enough after a name, that may go on after a breath. over: these are the last words. */
export type Pause = 'none' | 'short' | 'long' | 'over'
export type Heard = { text: string; pause: Pause }

const FRAME = SAMPLE_RATE / 25
const FRAME_SECONDS = FRAME / SAMPLE_RATE
const SHORT_PAUSE = 0.6
const LONG_PAUSE = 0.9
/** The voice is above the noise by at least this share of the way to its loudest. */
const VOICED = 0.4
/** Decibels a frame: the noise may rise, and the voice may weaken. */
const FLOOR_RISE = 0.03
const PEAK_FALL = 0.05
/** Between the noise and a voice, in decibels. */
const LEAST_CONTRAST = 6

/** How long nobody has spoken. Coarse, but at once: the engine only knows once it has written the words. */
function createQuiet() {
  let floor = Infinity
  let peak = -Infinity
  let smooth: number | undefined
  let before = 0
  let quiet = 0

  return (frame: Float32Array) => {
    let power = 1e-9
    for (const sample of frame) {
      // The road rumbles low, the voice does not.
      power += (sample - 0.95 * before) ** 2
      before = sample
    }
    const level = 10 * Math.log10(power / frame.length)
    smooth = smooth === undefined ? level : 0.5 * smooth + 0.5 * level
    floor = Math.min(smooth, floor + FLOOR_RISE)
    peak = Math.max(smooth, peak - PEAK_FALL, floor + LEAST_CONTRAST)
    quiet = smooth > floor + VOICED * (peak - floor) ? 0 : quiet + FRAME_SECONDS
    return quiet
  }
}

/** A sentence that goes on has no end yet, and one letter is not yet a word. */
const unfinished = (text: string) => text.replace(/[\s.!?…]+$/, '')
const isGuess = ({ text }: Word) => text.length === 1

/** Sentences, one after the other, from a sound that never stops. */
export function createDictation(recognizer: Recognizer, words: string, tell: (heard: Heard) => void) {
  const silence = createQuiet()
  let session = recognizer.listen(words)
  let sure: Word[] = []
  let told: Heard = { text: '', pause: 'none' }
  let waiting = new Float32Array(0)

  const textOf = (words: readonly Word[]) => words.map(({ text, join }, i) => (i && !join ? ` ${text}` : text)).join('')

  function say(heard: Heard) {
    // What a gust becomes.
    if (!/\p{L}/u.test(heard.text) || (heard.text === told.text && heard.pause === told.pause)) return
    told = heard
    tell(heard)
  }

  function end(text: string) {
    session.close()
    session = recognizer.listen(words)
    sure = []
    say({ text, pause: 'over' })
    told = { text: '', pause: 'none' }
  }

  function hearFrame(frame: Float32Array) {
    const quiet = silence(frame)
    let { text } = told
    let over = false
    for (const hearing of session.hear(frame)) {
      if (hearing.type === 'commit') {
        sure.push(...hearing.words)
        text = textOf(sure)
        over = true
      } else if (hearing.type === 'partial') {
        const { open, tail } = hearing
        const newest = textOf(tail.length && isGuess(tail.at(-1)!) ? tail.slice(0, -1) : tail)
        over &&= !open.length && !newest
        if (!over) text = [unfinished(textOf([...sure, ...open])), unfinished(newest)].filter(Boolean).join(' ')
      }
    }
    if (over) end(text)
    else if (text) say({ text, pause: quiet < SHORT_PAUSE ? 'none' : quiet < LONG_PAUSE ? 'short' : 'long' })
  }

  return {
    hear(samples: Float32Array) {
      const sound = new Float32Array(waiting.length + samples.length)
      sound.set(waiting)
      sound.set(samples, waiting.length)
      let at = 0
      for (; at + FRAME <= sound.length; at += FRAME) hearFrame(sound.subarray(at, at + FRAME))
      waiting = sound.slice(at)
    },
    /** Does not wait for a longer silence. `again`: hears the whole sentence once more, better and slower. */
    finish(again: boolean) {
      if (!told.text) return
      const last = again ? session.finish().flatMap(hearing => (hearing.type === 'commit' ? hearing.words : [])) : []
      end(last.length ? textOf([...sure, ...last]) : told.text)
    },
    close: () => session.close(),
  }
}
