/** What stands before the first `:` is the scheme only when `//` follows: `192.168.1.50:8080` has none. */
const SCHEME = /^[a-z][a-z\d+.-]*:\/\//i

/** The whole address of a Wi-Fi camera, `http://` being optional. Empty when nothing was typed, null when no camera can answer there. */
export function tidyCameraAddress(typed: string): string | null {
  const bare = typed.replace(/\s+/g, '')
  if (!bare) return ''
  // A lone word is a slip rather than the name of a machine.
  if (!SCHEME.test(bare) && !/[.:]/.test(bare)) return null
  const whole = SCHEME.test(bare) ? bare : `http://${bare}`
  if (!URL.canParse(whole)) return null
  const { protocol, href } = new URL(whole)
  return protocol === 'http:' || protocol === 'https:' ? href : null
}
