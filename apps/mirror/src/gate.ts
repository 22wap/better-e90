import { createHash, timingSafeEqual } from 'node:crypto'

const HOUR_MS = 3_600_000
/** For everybody together: behind a proxy, an address proves nothing. */
const MOST_WRONG_AN_HOUR = 10

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Lets in whoever knows the token. After too many wrong ones, nobody, for as long as it takes. */
export function createGate(token: string) {
  const expected = digest(token)
  let wrong: number[] = []

  return function knock(given: string, now = Date.now()): 'open' | 'wrong' | 'locked' {
    wrong = wrong.filter(date => now - date < HOUR_MS)
    if (wrong.length >= MOST_WRONG_AN_HOUR) return 'locked'
    // Digests, for the time taken to tell nothing, not even the length.
    if (timingSafeEqual(digest(given), expected)) return 'open'
    wrong.push(now)
    return 'wrong'
  }
}
