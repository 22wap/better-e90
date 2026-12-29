/** Hands over what the microphone hears, as 16-bit numbers, about every 40 ms. */
class Microphone extends AudioWorkletProcessor {
  sound = new Int16Array(1024)
  length = 0

  process([input]) {
    const [channel] = input
    if (!channel) return true
    for (const sample of channel) this.sound[this.length++] = Math.max(-1, Math.min(1, sample)) * 0x7fff
    if (this.length === this.sound.length) {
      this.port.postMessage(this.sound.buffer, [this.sound.buffer])
      this.sound = new Int16Array(1024)
      this.length = 0
    }
    return true
  }
}

registerProcessor('microphone', Microphone)
