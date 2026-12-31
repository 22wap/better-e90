<script setup lang="ts">
import { useStage } from '../stage/stage'
import FullView from './FullView.vue'
import NearCard from './NearCard.vue'
import { useBeeps } from './use-beeps'

const { parking } = useStage()
useBeeps()
</script>

<!-- What is around the car: the whole screen in reverse, a card when something is near at low speed. Neither exists while it is not shown. -->
<template>
  <div>
    <Transition name="card"><NearCard v-if="parking === 'card'" /></Transition>
    <Transition name="full"><FullView v-if="parking === 'full'" /></Transition>
  </div>
</template>

<style scoped>
/* Nothing on the way in for the whole view: whoever goes backwards does not wait. */
.card-enter-active {
  transition: opacity 0.1s ease-out;
}
.full-leave-active,
.card-leave-active {
  pointer-events: none;
  transition: opacity var(--calm) ease-out;
}
.card-enter-from,
.full-leave-to,
.card-leave-to {
  opacity: 0;
}
</style>
