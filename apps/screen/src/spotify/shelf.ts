import { ref, shallowRef } from 'vue'

/** A list read when it is looked at, and kept for a while. */
export function createShelf<T>(read: () => Promise<T[]>, keepMs: number) {
  /** null: never read. */
  const items = shallowRef<T[] | null>(null)
  const failed = ref(false)
  let readAt = -Infinity
  let reading = false

  return {
    items,
    failed,
    async look() {
      if (reading || performance.now() - readAt < keepMs) return
      reading = true
      try {
        items.value = await read()
        readAt = performance.now()
        failed.value = false
      } catch {
        failed.value = true
      }
      reading = false
    },
    empty() {
      items.value = null
      readAt = -Infinity
    },
  }
}
