/** noDevice: Spotify is open nowhere. limited: too many requests, wait. */
export type SpotifyFailure = 'unreachable' | 'signedOut' | 'refused' | 'noDevice' | 'limited'

export class SpotifyError extends Error {
  constructor(readonly failure: SpotifyFailure) {
    super(failure)
  }
}
