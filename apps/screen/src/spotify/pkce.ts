const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

/** A secret of 43 characters, the least the standard allows for a verifier. */
export const randomSecret = () => base64Url(crypto.getRandomValues(new Uint8Array(32)))

/** What Spotify is shown first: only the holder of the verifier could have made it. */
export async function challengeFor(verifier: string) {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
}
