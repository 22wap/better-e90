import type { DeviceState, DeviceTopic, Media } from '@e90/protocol'

const POSITION_SECONDS = 1 / 5
/** Seconds between the song and what the screen counts by itself before telling it again. */
const MEDIA_DRIFT = 0.5

/** True when a screen told `sent` some seconds ago knows `next` by counting on. */
function expected(sent: Media, next: Media, since: number) {
  if (sent.title !== next.title || sent.source.name !== next.source.name || sent.playing !== next.playing) return false
  return Math.abs(sent.elapsed + (sent.playing ? since : 0) - next.elapsed) < MEDIA_DRIFT
}

/** Follows what one screen already knows of the head unit, and gives only the topics that changed. */
export class DeviceFeed {
  private sent: Partial<DeviceState> = {}
  private positionAt = 0
  private mediaAt = 0

  /** `now` in seconds of real time. */
  next(state: DeviceState, now: number): Partial<DeviceState> | null {
    const changed = (Object.keys(state) as DeviceTopic[]).filter(topic => {
      if (this.sent[topic] === state[topic]) return false
      if (topic === 'position' && this.sent.position) return now - this.positionAt >= POSITION_SECONDS
      if (topic === 'media' && this.sent.media && state.media) return !expected(this.sent.media, state.media, now - this.mediaAt)
      return true
    })
    if (!changed.length) return null
    const patch: Partial<DeviceState> = Object.fromEntries(changed.map(topic => [topic, state[topic]]))
    if (patch.position) this.positionAt = now
    if (patch.media) this.mediaAt = now
    Object.assign(this.sent, patch)
    return patch
  }
}
