<script setup lang="ts">
import { computed } from 'vue'
import { heldWhile, useGear, useSpeed } from '../car'
import { useStage } from '../stage/stage'
import { DASH, formatNumber } from '../ui/format'
import { useSteadyRpm } from './steady-rpm'

const { enlarged } = defineProps<{ /** Along the road: as tall as two rows of readings. */ enlarged: boolean }>()

const { mode } = useStage()
const { displayed: speed } = useSpeed()
const { gear } = useGear()
const rpm = useSteadyRpm()
const place = computed(() => (mode.value !== 'drive' ? 'standing' : enlarged ? 'large' : 'small'))
const shown = computed(() => formatNumber(speed.value))
/** Along the road it stands among the other readings. */
const shownRpm = heldWhile(
  () => place.value !== 'standing',
  () => formatNumber(rpm.value),
)
</script>

<!--
  The speed goes from the top left corner to the bottom of the map. What goes with it stands under it here, beside it there: it fades from one to the other.
  What stands beside it keeps the same distance whatever the number of digits.
-->
<template>
  <div :class="place" :style="{ '--digits': shown.length }">
    <p class="speed glides">{{ shown }}</p>
    <div class="under glides" :class="{ absent: place !== 'standing' }">
      <p class="unit">km/h</p>
      <p class="row">
        <span class="gear">{{ gear ?? DASH }}</span><span class="rpm">{{ shownRpm }}</span><span class="unit">tr/min</span>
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
/* From the top of the labels to the foot of the values, one row of them or two. */
.small .speed {
  transform: translate(125px, 616px) scale(0.375);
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

.beside {
  /* Where the last digit ends, and a little more. */
  --x: calc(140px + var(--digits) * 78.2px);
}
.small .beside {
  --x: calc(138px + var(--digits) * 32.6px);
}
.gear.beside {
  font-size: 56px;
  transform: translate(var(--x), 556px);
}
.unit.beside {
  transform: translate(var(--x), 652px);
}
.small .gear.beside {
  transform: translate(var(--x), 621px) scale(0.6);
}
.small .unit.beside {
  transform: translate(var(--x), 655px) scale(0.84);
}
</style>
