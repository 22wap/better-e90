const PATIENCE_MS = 500

/**
 * For a value the simulator owns and the user edits: states sent before the simulator heard the edit still hold the old value,
 * and showing them would make the control jump back.
 */
export class Echo<T> {
  private sent: { value: T; until: number } | null = null

  constructor(private readonly same: (a: T, b: T) => boolean) {}

  send(value: T) {
    this.sent = { value, until: performance.now() + PATIENCE_MS }
  }

  /** False while `remote` may be older than the last edit. The simulator wins in the end: it may have refused or moved the value. */
  accepts(remote: T) {
    if (this.sent && !this.same(remote, this.sent.value) && performance.now() < this.sent.until) return false
    this.sent = null
    return true
  }
}
