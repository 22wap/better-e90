import { onScopeDispose, ref, watch } from 'vue'
import { useClock } from '../car'

const TICK_MS = 5000

/** The car's clock, carried on by the screen while the car is silent. null until the car has given the time once. */
export function useSteadyClock() {
  const { time } = useClock()
  const shown = ref(time.value)
  let last = 0

  watch(
    time,
    now => {
      if (now === null) return
      shown.value = now
      last = performance.now()
    },
    { immediate: true },
  )

  const timer = setInterval(() => {
    if (time.value !== null || shown.value === null) return
    const minutes = Math.floor((performance.now() - last) / 60_000)
    if (minutes === 0) return
    last += minutes * 60_000
    const [hour, minute] = shown.value.split(':').map(Number) as [number, number]
    const total = (hour * 60 + minute + minutes) % 1440
    shown.value = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }, TICK_MS)
  onScopeDispose(() => clearInterval(timer))

  return shown
}
