import { ASSISTANT_SAMPLE_RATE } from '@e90/protocol'

const BYTES_PER_MS = (ASSISTANT_SAMPLE_RATE * 2) / 1000
const HEADER_BYTES = 44

/** The sound of an exchange, to go back to the start of a sentence. Dates are in ms of sound since the beginning. */
export class Recording {
  private bytes = new Uint8Array(BYTES_PER_MS * 16_000)
  private length = 0

  get duration() {
    return this.length / BYTES_PER_MS
  }

  add(sound: Uint8Array) {
    if (this.length + sound.length > this.bytes.length) {
      const larger = new Uint8Array(Math.max(this.bytes.length * 2, this.length + sound.length))
      larger.set(this.bytes.subarray(0, this.length))
      this.bytes = larger
    }
    this.bytes.set(sound, this.length)
    this.length += sound.length
  }

  /** A WAV file of what was heard between two dates. */
  wav(from: number, to = this.duration): Uint8Array<ArrayBuffer> {
    const start = Math.max(0, Math.round(from * BYTES_PER_MS) & ~1)
    const sound = this.bytes.subarray(start, Math.max(start, Math.min(this.length, Math.round(to * BYTES_PER_MS) & ~1)))
    const file = new Uint8Array(HEADER_BYTES + sound.length)
    const view = new DataView(file.buffer)
    const label = (at: number, text: string) => [...text].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)))
    label(0, 'RIFF')
    view.setUint32(4, HEADER_BYTES - 8 + sound.length, true)
    label(8, 'WAVEfmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, ASSISTANT_SAMPLE_RATE, true)
    view.setUint32(28, ASSISTANT_SAMPLE_RATE * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    label(36, 'data')
    view.setUint32(40, sound.length, true)
    file.set(sound, HEADER_BYTES)
    return file
  }
}
