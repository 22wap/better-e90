<script setup lang="ts">
import { computed } from 'vue'
import { useGear, useSpeed } from '../car'
import { useStage } from '../stage/stage'
import { DASH, formatNumber } from '../ui/format'
import { useSteadyRpm } from './steady-rpm'

const { mode } = useStage()
const { displayed: speed } = useSpeed()
const { gear } = useGear()
const rpm = useSteadyRpm()
/** The strip takes over the engine speed there. */
const small = computed(() => mode.value === 'guide')
</script>

<!-- Large at the top left, or small at the bottom left of the map: the same figures, moved and scaled. -->
<template>
  <div :class="{ small }">
    <p class="speed glides">{{ formatNumber(speed) }}</p>
    <p class="gear glides">{{ gear ?? DASH }}</p>
    <p class="unit speed-unit glides">km/h</p>
    <p class="rpm glides" :class="{ absent: small }">{{ formatNumber(rpm) }}</p>
    <p class="unit rpm-unit glides" :class="{ absent: small }">tr/min</p>
  </div>
</template>

<style scoped>
p {
  position: absolute;
  top: 0;
  left: 0;
  line-height: 1;
  white-space: nowrap;
  transform-origin: 0 0;
}
.speed {
  width: 290px;
  font-size: var(--type-hero);
  font-weight: 500;
  text-align: right;
  transform: translate(116px, 12px);
}
.gear {
  font-size: 84px;
  font-weight: 500;
  color: var(--amber);
  transform: translate(430px, 22px);
}
.unit {
  font-size: var(--type-body);
  color: var(--text-dim);
}
.speed-unit {
  transform: translate(430px, 148px);
}
.rpm {
  width: 290px;
  font-size: 42px;
  text-align: right;
  transform: translate(116px, 184px);
}
.rpm-unit {
  transform: translate(430px, 198px);
}
.small .speed {
  transform: translate(116px, 617px) scale(0.42);
}
.small .gear {
  transform: translate(250px, 620px) scale(0.44);
}
.small .speed-unit {
  transform: translate(250px, 659px) scale(0.84);
}
</style>
