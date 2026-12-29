<script setup lang="ts">
import { MapPin, Music, Smartphone } from 'lucide-vue-next'
import type { Component } from 'vue'
import SeverityMark from '../ui/SeverityMark.vue'
import { useNotices } from './notices'

const { visible, belowTelltales, dismiss } = useNotices()
/** Simple events wear their own icon, everything else the mark of its severity. */
const icons: Record<string, Component> = { phone: Smartphone, media: Music, arrival: MapPin }
</script>

<!-- A touch sends a notification away, except one that asks to stop. -->
<template>
  <TransitionGroup name="notice" tag="div" class="stack" :class="{ below: belowTelltales }" aria-live="polite">
    <p
      v-for="({ id, severity, text }, index) in visible"
      :key="id"
      class="notice"
      :class="severity"
      :style="{ '--row': index }"
      @click="severity !== 'stop' && dismiss(id)"
    >
      <component :is="icons[id]" v-if="icons[id]" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
      <SeverityMark v-else :severity="severity" />
      {{ text }}
    </p>
  </TransitionGroup>
</template>

<style scoped>
.stack {
  --from: 0px;
}
.below {
  --from: 80px;
}
.notice {
  position: absolute;
  top: 20px;
  left: calc(var(--bar-width) + (1920px - var(--bar-width)) / 2 - 290px);
  right: calc((1920px - var(--bar-width)) / 2 - 290px);
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: max-content;
  max-width: 580px;
  height: var(--touch);
  margin: 0 auto;
  padding: 0 28px 0 22px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  font-size: 27px;
  line-height: 1.05;
  text-wrap: balance;
  font-weight: 500;
  pointer-events: auto;
  transform: translateY(calc(var(--from) + var(--row) * 80px));
  transition:
    opacity var(--calm) var(--ease-out),
    transform var(--calm) var(--ease-out);
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.stop {
  border-color: var(--red);
}
.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  transform: translateY(calc(var(--from) + var(--row) * 80px - 16px));
}
</style>
