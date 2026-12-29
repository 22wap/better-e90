<script setup lang="ts">
import { computed, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'
import TelltaleIcon from '../notifications/TelltaleIcon.vue'
import { useTelltales } from '../notifications/telltales'

/** The last place counts the others when there are too many. */
const PLACES = 5

const telltales = useTelltales()
const shown = computed(() => (telltales.value.length > PLACES ? telltales.value.slice(0, PLACES - 1) : telltales.value))
const more = computed(() => telltales.value.length - shown.value.length)

const row = useTemplateRef<ComponentPublicInstance>('row')
// One that goes away leaves the flow at once: it must fade where it stands while the others close up. Runs before the page changes.
watch(telltales, () => {
  for (const lamp of (row.value!.$el as HTMLElement).children as HTMLCollectionOf<HTMLElement>) lamp.style.left = `${lamp.offsetLeft}px`
})
</script>

<!-- Only the first one says its name: a different key when it does, so that it changes in a fade and never in width. -->
<template>
  <TransitionGroup ref="row" name="lamp" tag="div" class="row" role="group" aria-label="Témoins">
    <p v-for="({ id, severity, label }, index) in shown" :key="index ? id : `${id} ${label}`" class="lamp" :class="severity">
      <TelltaleIcon :id="id" />
      <span :class="index ? 'unseen' : 'label'">{{ label }}</span>
    </p>
    <p v-if="more" key="more" class="lamp more" :aria-label="`${more} autres`">+{{ more }}</p>
  </TransitionGroup>
</template>

<style scoped>
.row {
  display: flex;
  justify-content: center;
  gap: 6px;
  height: 64px;
}
/* A ground of its own: the map passes behind. */
.lamp {
  display: flex;
  align-items: center;
  height: 64px;
  padding: 0 10px;
  border-radius: var(--radius);
  background: rgb(12 13 14 / 0.94);
  white-space: nowrap;
  transition:
    opacity var(--calm) var(--ease-out),
    transform var(--calm) var(--ease-out);
}
.stop {
  color: var(--red);
}
.warning {
  color: var(--amber);
}
.label {
  padding: 0 8px 0 12px;
  font-weight: 500;
  color: var(--text);
}
.unseen {
  position: absolute;
  opacity: 0;
}
.more {
  font-weight: 500;
  color: var(--text-dim);
}
.lamp-enter-from,
.lamp-leave-to {
  opacity: 0;
}
/* Once the others have made room. */
.lamp-enter-active {
  transition-delay: 0.15s;
}
.lamp-leave-active {
  position: absolute;
}
</style>
