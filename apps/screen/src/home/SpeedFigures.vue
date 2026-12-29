<script setup lang="ts">
import { computed } from 'vue'
import { useGear, useSpeed } from '../car'
import { useStage } from '../stage/stage'
import { DASH, formatNumber } from '../ui/format'
import { useSteadyRpm } from './steady-rpm'

const { enlarged } = defineProps<{ /** Along the road: as tall as two rows of readings. */ enlarged: boolean }>()

const { mode } = useStage()
const { displayed: speed } = useSpeed()
const { gear } = useGear()
const rpm = useSteadyRpm()
const place = computed(() => (mode.value !== 'drive' ? 'standing' : enlarged ? 'large' : 'small'))
</script>

<!--
  The speed goes from the top left corner to the bottom of the map. What goes with it stands under it here, beside it there: it fades from one to the other.
  Nothing depends on how many digits there are.
-->
<template>
  <div :class="place">
    <p class="speed glides">{{ formatNumber(speed) }}</p>
    <div class="under glides" :class="{ absent: place !== 'standing' }">
      <p class="unit">km/h</p>
      <p class="row">
        <span class="gear">{{ gear ?? DASH }}</span><span class="rpm">{{ formatNumber(rpm) }}</span><span class="unit">tr/min</span>
      </p>
    </div>
    <p class="gear beside glides" :class="{ absent: place === 'standing' }">{{ gear ?? DASH }}</p>
    <p class="unit beside glides" :class="{ absent: place === 'standing' }">km/h</p>
  </div>
</template>

<style scoped>
.speed,
.under,
.beside {
  position: absolute;
  top: 0;
  left: 0;
  line-height: 1;
  white-space: nowrap;
  transform-origin: 0 0;
}
/* The blank beside a digit grows with it: the ink stays on the margin at every size. */
.speed {
  font-size: var(--type-hero);
  font-weight: 500;
  transform: translate(121px, 6px);
}
.small .speed {
  transform: translate(124px, 608px) scale(0.42);
}
.large .speed {
  transform: translate(120px, 532px) scale(0.9);
}

.unit {
  font-size: var(--type-body);
  color: var(--text-dim);
}
.gear {
  font-weight: 500;
  color: var(--amber);
}
.under {
  transform: translate(128px, 184px);
}
.row {
  display: flex;
  align-items: baseline;
  margin-top: 14px;
  font-size: 42px;
}
.row .gear {
  width: 44px;
}
.rpm {
  width: 100px;
  margin-right: 10px;
  text-align: right;
}

.gear.beside {
  font-size: 56px;
  transform: translate(376px, 556px);
}
.unit.beside {
  transform: translate(376px, 652px);
}
.small .gear.beside {
  transform: translate(250px, 616px) scale(0.66);
}
.small .unit.beside {
  transform: translate(250px, 656px) scale(0.84);
}
</style>
