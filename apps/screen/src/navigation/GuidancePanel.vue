<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '../ui/BaseButton.vue'
import { useNavigation } from '.'
import { distanceBefore, formatClock, formatDistance, formatTravelTime } from './format'
import ManeuverIcon from './ManeuverIcon.vue'

const { status, destination, progress, retry } = useNavigation()

const before = computed(() => progress.value && distanceBefore(progress.value.nextDistance))
const heading = computed(() => {
  const next = progress.value?.next
  return next?.maneuver === 'arrive' ? destination.value?.name : (next?.road ?? next?.instruction)
})
</script>

<!-- 560 x 232, the same on the home and in the map. -->
<template>
  <section v-if="destination" class="guidance">
    <template v-if="status === 'arrived' || status === 'failed' || !progress">
      <div class="notice">
        <p class="state">{{ status === 'arrived' ? 'Vous êtes arrivé' : status === 'failed' ? 'Pas d’itinéraire' : 'Calcul de l’itinéraire' }}</p>
        <p class="road">{{ destination.name }}</p>
      </div>
      <BaseButton v-if="status === 'failed'" class="retry" label="Réessayer" @click="retry" />
    </template>
    <template v-else>
      <div class="next">
        <ManeuverIcon class="arrow" :step="progress.next" />
        <div class="words">
          <p v-if="before" class="distance">{{ before.value }}<span class="unit">{{ before.unit }}</span></p>
          <p v-else class="distance now">maintenant</p>
          <p class="road">{{ heading }}</p>
        </div>
        <p v-if="progress.then" class="then">puis<ManeuverIcon class="small" :step="progress.then" small /></p>
      </div>
      <p class="summary">
        <span class="arrival">{{ formatClock(progress.arrival) }}</span>
        <span>{{ formatTravelTime(progress.duration) }}</span>
        <span>{{ formatDistance(progress.distance) }}</span>
      </p>
    </template>
  </section>
</template>

<style scoped>
.guidance {
  display: flex;
  flex-direction: column;
  width: 560px;
  height: 232px;
  border-radius: var(--radius);
  background: rgb(12 13 14 / 0.94);
}
.next {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-3);
  min-height: 0;
  padding: 0 var(--space-3);
}
.arrow {
  width: 116px;
  height: 116px;
}
.words {
  flex: 1;
  min-width: 0;
}
.distance {
  font-size: 76px;
  font-weight: 600;
  line-height: 1;
}
.now {
  font-size: 60px;
  line-height: 76px;
}
.unit {
  margin-left: 10px;
  font-size: 36px;
  font-weight: 500;
}
.road {
  overflow: hidden;
  font-size: 30px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.then {
  position: absolute;
  top: 18px;
  right: var(--space-3);
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text-dim);
  font-size: var(--type-caption);
}
.small {
  width: 52px;
  height: 52px;
}
.summary {
  display: flex;
  gap: var(--space-4);
  margin: 0 var(--space-3);
  border-top: 1px solid var(--line);
  color: var(--text-dim);
  font-size: 28px;
  line-height: 63px;
}
.arrival {
  color: var(--text);
  font-weight: 500;
}
.notice {
  margin: auto var(--space-3);
}
.state {
  font-size: var(--type-title);
  font-weight: 600;
}
.notice .road {
  color: var(--text-dim);
}
.retry {
  margin: 0 var(--space-3) var(--space-3);
  pointer-events: auto;
}
</style>
