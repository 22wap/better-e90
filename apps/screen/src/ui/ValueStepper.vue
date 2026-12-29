<script setup lang="ts">
import type { CommandResult } from '@e90/protocol'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { formatNumber, type Digits } from './format'
import { useAction } from './use-action'

/** How long to trust what was asked before showing again what the car says. */
const SETTLE_MS = 1500

const props = defineProps<{
  label: string
  value: number | null
  unit?: string
  digits?: Digits
  min: number
  max: number
  step: number
  set: (value: number) => Promise<CommandResult>
}>()

const { refusal, run } = useAction()
/** Asked but not confirmed yet: quick taps add up from here, the car being slower than a finger. */
const wanted = ref<number | null>(null)
const shown = computed(() => wanted.value ?? props.value)
let timer: ReturnType<typeof setTimeout> | undefined

const forget = () => (wanted.value = null)
watch(
  () => props.value,
  value => value === wanted.value && forget(),
)
onBeforeUnmount(() => clearTimeout(timer))

async function move(direction: 1 | -1) {
  if (shown.value === null) return
  const next = Math.min(props.max, Math.max(props.min, (Math.round(shown.value / props.step) + direction) * props.step))
  if (next === shown.value) return
  wanted.value = next
  clearTimeout(timer)
  timer = setTimeout(forget, SETTLE_MS)
  const result = await run(props.set(next))
  if (!result.ok) forget()
}
</script>

<template>
  <div class="stepper" :class="{ refused: refusal }">
    <button type="button" :aria-label="`${label} : moins`" :disabled="shown === null" @click="move(-1)">−</button>
    <p v-if="refusal" class="middle refusal">{{ refusal }}</p>
    <div v-else class="middle">
      <p class="label">{{ label }}</p>
      <p class="value" :class="{ asked: wanted !== null }">
        {{ formatNumber(shown, digits) }}<span v-if="unit" class="unit">{{ unit }}</span>
      </p>
    </div>
    <button type="button" :aria-label="`${label} : plus`" :disabled="shown === null" @click="move(1)">+</button>
  </div>
</template>

<style scoped>
.stepper {
  display: flex;
  align-items: center;
  height: 64px;
}
.refused .refusal {
  color: var(--red);
}
button {
  flex: none;
  width: 80px;
  height: 100%;
  border: 2px solid transparent;
  border-radius: 6px;
  background: var(--button);
  font-size: 40px;
  line-height: 1;
}
button:active {
  border-color: var(--amber);
}
button:disabled {
  color: #54585f;
}
.middle {
  flex: 1;
  text-align: center;
  line-height: 1.1;
}
.label {
  font-size: 20px;
  color: var(--text-dim);
}
.value {
  font-size: 30px;
  font-weight: 500;
}
.asked {
  color: var(--amber);
}
.unit {
  margin-left: 5px;
  font-size: 21px;
  font-weight: 400;
  color: var(--text-dim);
}
.refusal {
  font-size: 21px;
}
.refusal::first-letter {
  text-transform: uppercase;
}
</style>
