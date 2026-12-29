import { shallowRef, watch, type Ref } from 'vue'

const TICK_MS = 5000

/** The car's clock, carried on while the car is silent. null until the car has given the time once. */
export function carryOn(given: Readonly<Ref<string | null>>): Readonly<Ref<Date | null>> {
  const now = shallowRef<Date | null>(null)
  let last = 0
  let heardAt = 0

  watch(
    given,
    (time, _, onCleanup) => {
      if (time !== null) {
        now.value = new Date(time)
        last = now.value.getTime()
        heardAt = performance.now()
      } else if (now.value) {
        const timer = setInterval(() => (now.value = new Date(last + performance.now() - heardAt)), TICK_MS)
        onCleanup(() => clearInterval(timer))
      }
    },
    { immediate: true, flush: 'sync' },
  )
  return now
}
