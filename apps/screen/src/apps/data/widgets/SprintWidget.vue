<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useReadings } from '../../../car'
import { formatNumber } from '../../../ui/format'
import { SPRINT_KEY, type Widget } from '../pages'
import { Sprint } from '../sprint'
import { fittingSize, innerSize } from './frame'

const { widget } = defineProps<{ widget: Widget }>()

const { value, history: historyOf } = useReadings()
const history = historyOf(SPRINT_KEY)
const sprint = new Sprint()
let read = history.first

/** Starts made while the page was closed count too. */
function follow() {
  for (read = Math.max(read, history.first); read < history.end; read++) sprint.push(history.time(read), history.value(read))
  const { phase, startedAt, last } = sprint
  return { phase, elapsed: phase === 'running' ? history.time(history.end - 1) - startedAt : null, last }
}

const state = shallowRef(follow())
watch(value(SPRINT_KEY), () => (state.value = follow()))

const { width, height } = innerSize(widget)
const size = fittingSize(4, width - 30, Math.min(150, (height - 60) * 0.76))
const figure = computed(() => formatNumber(state.value.elapsed ?? state.value.last?.to100 ?? null, 1))
const running = computed(() => state.value.phase === 'running')
const timed = computed(() => state.value.elapsed !== null || state.value.last !== null)
const caption = computed(() => {
  const { phase, last } = state.value
  if (phase === 'running') return 'En cours'
  if (phase === 'ready') return 'Prêt au départ'
  return last ? `0 à 50 en ${formatNumber(last.to50, 1)} s` : 'Départ arrêté'
})
</script>

<template>
  <p class="figure" :class="{ running }" :style="{ fontSize: `${size}px` }">{{ figure }}<small v-if="timed">s</small></p>
  <p class="caption">{{ caption }}</p>
</template>

<style scoped>
.figure {
  font-weight: 500;
  line-height: 1.1;
}
.running {
  color: var(--amber);
}
small {
  margin-left: 8px;
  font-size: var(--type-body);
  font-weight: 400;
}
.caption,
small {
  color: var(--text-dim);
}
</style>
