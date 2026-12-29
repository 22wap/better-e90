import { computed, inject, readonly, ref, shallowRef, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import { challengeFor, randomSecret } from './pkce'
import { SpotifyError } from './error'

const STORAGE_KEY = 'e90.spotify'
const SIGN_IN_KEY = 'e90.spotify.signIn'
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-recently-played playlist-read-private'
/** Renewed this long before its end, so that no request leaves with a token about to die. */
const MARGIN_MS = 60_000
const TIMEOUT_MS = 8000

type Tokens = { access: string; refresh: string; expiresAt: number }
type Saved = { clientId: string | null; tokens: Tokens | null }
type SignIn = { verifier: string; state: string; address: string }
type TokenAnswer = { access_token: string; refresh_token?: string; expires_in: number }

/**
 * signIn: the last attempt did not go through. expired: revoked, or older than six months. client: unknown client id.
 * refused: this account may not use the app, or has no Premium.
 */
export type SpotifyProblem = 'signIn' | 'expired' | 'client' | 'refused'

export type SpotifySession = {
  clientId: Readonly<Ref<string | null>>
  connected: ComputedRef<boolean>
  problem: Readonly<Ref<SpotifyProblem | null>>
  /** Where Spotify sends the driver back. To be declared, to the letter, in the app of its dashboard. */
  returnAddress: string
  /** Spotify only comes back to HTTPS or to 127.0.0.1. */
  reachable: boolean
  setClientId(id: string | null): void
  /** Leaves the page for Spotify's own. */
  connect(): Promise<void>
  disconnect(): void
  /** A token to send now, null when not connected. `rejected`: the one Spotify has just turned down. */
  access(rejected?: string): Promise<string | null>
  /** Spotify no longer accepts what we have. */
  end(problem: 'expired' | 'refused'): void
}

const load = (): Saved => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{"clientId":null,"tokens":null}')

/** The link with a Spotify account: Authorization Code with PKCE, without server nor secret. Coming back from Spotify, puts back the address the page had. */
export function createSession(accounts = 'https://accounts.spotify.com'): SpotifySession {
  const saved = shallowRef(load())
  const problem = ref<SpotifyProblem | null>(null)
  const returnAddress = `${location.origin}/`

  function save(change: Partial<Saved>) {
    saved.value = { ...saved.value, ...change }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved.value))
  }

  const post = (body: Record<string, string>) =>
    fetch(`${accounts}/api/token`, { method: 'POST', body: new URLSearchParams(body), signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => {
      throw new SpotifyError('unreachable')
    })

  const tokensFrom = (answer: TokenAnswer, refresh = ''): Tokens => ({
    access: answer.access_token,
    refresh: answer.refresh_token ?? refresh,
    expiresAt: Date.now() + answer.expires_in * 1000,
  })

  async function finishSignIn(clientId: string, code: string, verifier: string) {
    const answer = await post({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: returnAddress,
      code_verifier: verifier,
    }).catch(() => null)
    if (answer?.ok) save({ tokens: tokensFrom((await answer.json()) as TokenAnswer) })
    else problem.value = 'signIn'
  }

  function comeBack() {
    const pending = sessionStorage.getItem(SIGN_IN_KEY)
    const answer = new URLSearchParams(location.search)
    if (!pending || !answer.has('state')) return
    sessionStorage.removeItem(SIGN_IN_KEY)
    const { verifier, state, address } = JSON.parse(pending) as SignIn
    history.replaceState(null, '', address)
    const code = answer.get('code')
    if (code && saved.value.clientId && answer.get('state') === state) void finishSignIn(saved.value.clientId, code, verifier)
    else problem.value = 'signIn'
  }
  comeBack()

  async function renew(before: Tokens): Promise<string | null> {
    // Another page of the screen may have done it meanwhile: a refresh token only works once.
    const stored = load().tokens
    if (stored?.access !== before.access) {
      saved.value = { ...saved.value, tokens: stored }
      return stored?.access ?? null
    }
    const answer = await post({ grant_type: 'refresh_token', refresh_token: before.refresh, client_id: saved.value.clientId ?? '' })
    // Disconnected, or connected again, while Spotify was answering.
    if (saved.value.tokens?.refresh !== before.refresh) return saved.value.tokens?.access ?? null
    if (answer.ok) {
      const tokens = tokensFrom((await answer.json()) as TokenAnswer, before.refresh)
      save({ tokens })
      return tokens.access
    }
    const { error } = (await answer.json().catch(() => ({}))) as { error?: string }
    if (error === 'invalid_grant') {
      end('expired')
      return null
    }
    if (error === 'invalid_client') problem.value = 'client'
    throw new SpotifyError('unreachable')
  }

  function end(reason: 'expired' | 'refused') {
    problem.value = reason
    if (reason === 'expired') save({ tokens: null })
  }

  return {
    clientId: computed(() => saved.value.clientId),
    connected: computed(() => saved.value.tokens !== null),
    problem: readonly(problem),
    returnAddress,
    reachable: isSecureContext && location.hostname !== 'localhost',
    setClientId(clientId) {
      problem.value = null
      save({ clientId, tokens: null })
    },
    async connect() {
      const signIn: SignIn = { verifier: randomSecret(), state: randomSecret(), address: location.href }
      sessionStorage.setItem(SIGN_IN_KEY, JSON.stringify(signIn))
      const question = new URLSearchParams({
        client_id: saved.value.clientId ?? '',
        response_type: 'code',
        redirect_uri: returnAddress,
        scope: SCOPES,
        state: signIn.state,
        code_challenge_method: 'S256',
        code_challenge: await challengeFor(signIn.verifier),
      })
      location.assign(`${accounts}/authorize?${question}`)
    },
    disconnect() {
      problem.value = null
      save({ tokens: null })
    },
    async access(rejected) {
      const { tokens } = saved.value
      if (!tokens) return null
      if (tokens.access !== rejected && Date.now() < tokens.expiresAt - MARGIN_MS) return tokens.access
      return navigator.locks.request(STORAGE_KEY, () => renew(tokens))
    },
    end,
  }
}

export const spotifySessionKey: InjectionKey<SpotifySession> = Symbol('spotify session')

export function useSpotifySession(): SpotifySession {
  const session = inject(spotifySessionKey)
  if (!session) throw new Error('No Spotify session provided')
  return session
}
