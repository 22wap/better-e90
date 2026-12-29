import type { Media } from '@e90/protocol'
import type { SpotifyItem } from './api'

/** Seconds between what the phone and Spotify say of the same song. */
const DURATION_GAP = 3

/** Bluetooth is not careful with accents, capitals and punctuation. A title made of signs only stays as it is. */
const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim() || text

const holds = (text: string, part: string) => ` ${text} `.includes(` ${part} `)

/** Is this what the head unit is playing? The phone gives one artist, or all of them in one line. */
export function sameTrack({ title, artist, duration }: Media, item: SpotifyItem) {
  if (plain(title) !== plain(item.title)) return false
  if (artist === null) return duration !== null && Math.abs(duration - item.duration) <= DURATION_GAP
  const heard = plain(artist)
  return item.artists.map(plain).some(name => holds(heard, name) || holds(name, heard))
}
