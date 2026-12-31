import { computed, ref, watch, type Ref } from 'vue'
import type { Notice } from './matching'

/** km/h above the limit before saying so: a foot is never perfectly still. */
const TOLERANCE = 2
/** Milliseconds inside a zone, below its limit, after which it needs no more attention: a zone may last for minutes. */
const CALM_AFTER_MS = 4000

export type Alert = ReturnType<typeof createAlert>

/** How much attention the notice deserves. `speed`: what the speedometer shows, in km/h. */
export function createAlert(notice: Readonly<Ref<Notice | null>>, speed: Readonly<Ref<number | null>>) {
  const inside = computed(() => notice.value?.before === 0)

  const over = ref(false)
  watch([speed, notice], () => {
    const limit = notice.value?.danger.limit
    if (speed.value === null || !limit) over.value = false
    else over.value = speed.value > limit + (over.value ? 0 : TOLERANCE)
  })

  const calm = ref(false)
  watch(
    () => inside.value && !over.value,
    (told, _, onCleanup) => {
      calm.value = false
      if (!told) return
      const timer = setTimeout(() => (calm.value = true), CALM_AFTER_MS)
      onCleanup(() => clearTimeout(timer))
    },
    { immediate: true },
  )

  return {
    inside,
    /** Above the limit of the danger. */
    over,
    /** Inside for a while and below the limit. */
    calm,
    /** To be noticed from the corner of the eye. */
    pressing: computed(() => notice.value !== null && !calm.value),
  }
}
