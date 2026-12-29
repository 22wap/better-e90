<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWindows, type WindowName } from '../car'
import ActionButton from '../ui/ActionButton.vue'
import { formatNumber } from '../ui/format'

/** A shorter touch sends the window all the way, a longer one moves it only while held. */
const TAP_MS = 400
const END = { open: 100, close: 0 }

const { name } = defineProps<{ label: string; name: WindowName }>()

const windows = useWindows()
const opening = computed(() => windows[name].value)
const travelling = ref(false)
watch(opening, value => (value === END.open || value === END.close) && (travelling.value = false))

async function touch(action: 'open' | 'close') {
  if (travelling.value) return stop()
  travelling.value = opening.value !== END[action]
  const result = await windows.move(name, action)
  if (!result.ok) travelling.value = false
  return result
}

function stop() {
  travelling.value = false
  return windows.move(name, 'stop')
}

const release = (heldMs: number) => (heldMs > TAP_MS && travelling.value ? stop() : undefined)
</script>

<template>
  <div class="window">
    <p class="name">{{ label }}<span class="opening">Vitre {{ formatNumber(opening) }} %</span></p>
    <ActionButton label="Ouvrir" :action="() => touch('open')" :release="release" />
    <ActionButton label="Fermer" :action="() => touch('close')" :release="release" />
  </div>
</template>

<style scoped>
.window {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px 92px;
  align-items: center;
  gap: 6px;
}
/* A reason is too long for these small buttons: it takes the whole row. */
.window :deep(.refused) {
  position: absolute;
  inset: 0;
}
.name {
  font-size: 23px;
  line-height: 1.15;
  white-space: nowrap;
}
.opening {
  display: block;
  font-size: 24px;
  font-weight: 500;
}
</style>
