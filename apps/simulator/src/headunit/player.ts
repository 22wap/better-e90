import type { Media } from '@e90/protocol'
import { playlist } from './playlist'

/** Seconds after which `previous` goes back to the start of the song. */
const RESTART_AFTER = 3
const NOTHING = 'Aucune musique disponible'

/** The music of the connected phone. */
export class Player {
  current: Media | null = null
  private phone: string | null = null
  private stopped = false
  private index = 0
  private elapsed = 0
  private playing = false

  step(dt: number) {
    if (!this.current?.playing) return
    this.elapsed += dt
    if (this.elapsed >= playlist[this.index]!.duration) this.skip(1)
    this.update()
  }

  /** null: no phone connected. The song waits for its return. */
  follow(phone: string | null) {
    if (phone === this.phone) return
    this.phone = phone
    this.stopped = false
    this.update()
  }

  play() {
    if (this.phone === null) return NOTHING
    this.stopped = false
    this.playing = true
    this.update()
  }

  pause() {
    if (!this.current) return NOTHING
    this.playing = false
    this.update()
  }

  next() {
    if (!this.current) return NOTHING
    this.skip(1)
    this.update()
  }

  previous() {
    if (!this.current) return NOTHING
    if (this.elapsed > RESTART_AFTER) this.elapsed = 0
    else this.skip(-1)
    this.update()
  }

  seek(elapsed: number) {
    if (!this.current) return NOTHING
    this.elapsed = Math.min(playlist[this.index]!.duration, Math.max(0, elapsed))
    this.update()
  }

  stop() {
    this.stopped = true
    this.playing = false
    this.elapsed = 0
    this.update()
  }

  private skip(songs: number) {
    this.index = (this.index + songs + playlist.length) % playlist.length
    this.elapsed = 0
  }

  private update() {
    this.current =
      this.phone === null || this.stopped
        ? null
        : { source: { kind: 'bluetooth', name: this.phone }, ...playlist[this.index]!, elapsed: this.elapsed, playing: this.playing }
  }
}
