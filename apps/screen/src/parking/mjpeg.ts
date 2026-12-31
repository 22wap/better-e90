const HEADERS_END = new TextEncoder().encode('\r\n\r\n')

/** Cuts a `multipart/x-mixed-replace` body into its pictures. null when the type is not one. */
export function createFrameReader(contentType: string | null) {
  const boundary = /^multipart\/x-mixed-replace\s*;.*boundary="?([^";]+)"?/i.exec(contentType ?? '')?.[1]
  if (!boundary) return null
  // Some cameras already put the two dashes in the boundary they announce.
  const delimiter = new TextEncoder().encode(`--${boundary.trim().replace(/^-+/, '')}`)

  let buffer = new Uint8Array(1 << 18)
  /** What is not read yet is between the two. */
  let start = 0
  let end = 0
  /** Where the picture being received begins, null while in its headers, and its size when they give it. */
  let body: number | null = null
  let size: number | null = null
  /** Up to where the next delimiter has been looked for. */
  let searched = 0

  function find(pattern: Uint8Array, from: number) {
    const last = end - pattern.length
    for (let at = buffer.indexOf(pattern[0]!, from); at !== -1 && at <= last; at = buffer.indexOf(pattern[0]!, at + 1)) {
      if (pattern.every((byte, i) => buffer[at + i] === byte)) return at
    }
    return -1
  }

  function append(chunk: Uint8Array) {
    if (end + chunk.length > buffer.length) {
      const kept = buffer.subarray(start, end)
      const needed = kept.length + chunk.length
      if (needed > buffer.length) {
        buffer = new Uint8Array(needed * 2)
        buffer.set(kept)
      } else buffer.copyWithin(0, start, end)
      if (body !== null) body -= start
      searched -= start
      end -= start
      start = 0
    }
    buffer.set(chunk, end)
    end += chunk.length
  }

  /** Reads the headers of a picture. false when they are not all there. */
  function open() {
    const at = find(HEADERS_END, start)
    if (at === -1) return false
    const length = /content-length:\s*(\d+)/i.exec(new TextDecoder().decode(buffer.subarray(start, at)))
    size = length ? Number(length[1]) : null
    body = searched = at + HEADERS_END.length
    return true
  }

  /** Where the picture being received ends, null when it is not all there. */
  function endOf(from: number) {
    if (size !== null) return end - from < size ? null : from + size
    const at = find(delimiter, searched)
    if (at !== -1) return at
    searched = Math.max(from, end - delimiter.length)
    return null
  }

  /** Gives `take` every picture that is complete. What it receives is only good during the call. */
  return (chunk: Uint8Array, take: (picture: Uint8Array<ArrayBuffer>) => void) => {
    append(chunk)
    while (body !== null || open()) {
      const from = body!
      const to = endOf(from)
      if (to === null) return
      if (to > from) take(buffer.subarray(from, to))
      start = to
      body = null
    }
  }
}
