import { ASSISTANT_SAMPLE_RATE } from '@e90/protocol'
import workletUrl from './microphone.worklet.js?url'

/** From a whisper to a raised voice, in decibels. */
const QUIETEST = -52
const LOUDEST = -14

function meter(context: AudioContext, source: AudioNode) {
  const analyser = new AnalyserNode(context, { fftSize: 512 })
  source.connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  /** 0 to 1, at this instant. */
  return () => {
    analyser.getFloatTimeDomainData(samples)
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
    return Math.min(1, Math.max(0, (10 * Math.log10(power + 1e-9) - QUIETEST) / (LOUDEST - QUIETEST)))
  }
}

const notes = { done: [660, 880], problem: [392, 330] }

/** The ears and the voice of one exchange. */
export function createSound() {
  const context = new AudioContext({ sampleRate: ASSISTANT_SAMPLE_RATE, latencyHint: 'interactive' })
  const voice = new GainNode(context)
  voice.connect(context.destination)
  const playing = new Set<AudioBufferSourceNode>()
  let endsAt = 0
  let stream: MediaStream | undefined
  let closed = false

  return {
    voiceLevel: meter(context, voice),

    /** Resolves with the level of the microphone, null when there is none or it is not allowed. */
    async listen(heard: (sound: ArrayBuffer) => void): Promise<(() => number) | null> {
      // The browser hides the microphone from a page that is not served securely.
      if (!navigator.mediaDevices) return null
      try {
        // First: once the microphone is open, nothing may fail before it is ours to close.
        await context.audioWorklet.addModule(workletUrl)
        stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      } catch {
        return null
      }
      if (closed) {
        stream.getTracks().forEach(track => track.stop())
        return null
      }
      const source = new MediaStreamAudioSourceNode(context, { mediaStream: stream })
      const ears = new AudioWorkletNode(context, 'microphone', { numberOfOutputs: 0 })
      ears.port.onmessage = ({ data }) => heard(data as ArrayBuffer)
      source.connect(ears)
      return meter(context, source)
    },

    /** Plays after what is already waiting. `ended` once nothing is left. */
    say(sound: ArrayBuffer, ended: () => void) {
      const samples = new Int16Array(sound)
      const buffer = context.createBuffer(1, samples.length, ASSISTANT_SAMPLE_RATE)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) channel[i] = samples[i]! / 0x8000
      const source = new AudioBufferSourceNode(context, { buffer })
      source.connect(voice)
      endsAt = Math.max(endsAt, context.currentTime + 0.03)
      source.start(endsAt)
      endsAt += buffer.duration
      playing.add(source)
      source.onended = () => {
        playing.delete(source)
        if (!playing.size) ended()
      }
    },
    speaking: () => playing.size > 0,

    chime(name: keyof typeof notes) {
      notes[name].forEach((frequency, i) => {
        const start = context.currentTime + i * 0.11
        const note = new OscillatorNode(context, { frequency })
        const loudness = new GainNode(context, { gain: 0 })
        loudness.gain.setValueAtTime(0, start)
        loudness.gain.linearRampToValueAtTime(0.12, start + 0.012)
        loudness.gain.exponentialRampToValueAtTime(0.0005, start + 0.32)
        note.connect(loudness).connect(context.destination)
        note.start(start)
        note.stop(start + 0.34)
      })
    },

    close() {
      closed = true
      stream?.getTracks().forEach(track => track.stop())
      void context.close()
    },
  }
}
