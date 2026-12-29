/** A voice that needs no network. Android gives none to a page in a WebView. */
const offlineVoice = () => window.speechSynthesis?.getVoices().find(({ lang, localService }) => localService && lang.startsWith('fr'))

/** Returns what silences it, null when nothing can speak: `ended` never comes then. */
export function speak(text: string, ended: () => void): (() => void) | null {
  const voice = offlineVoice()
  if (!voice) return null
  const words = new SpeechSynthesisUtterance(text)
  words.voice = voice
  words.lang = voice.lang
  words.onend = words.onerror = ended
  speechSynthesis.speak(words)
  return () => {
    words.onend = words.onerror = null
    speechSynthesis.cancel()
  }
}
