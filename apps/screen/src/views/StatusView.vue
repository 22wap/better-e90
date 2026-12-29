<script setup lang="ts">
import { useClock, useOutsideTemperature } from '../car'
import { DASH, formatNumber } from '../ui/format'

const { time } = useClock()
const { temperature, iceRisk } = useOutsideTemperature()
</script>

<template>
  <p class="status">
    <svg v-if="iceRisk" class="ice" viewBox="0 0 24 24" role="img" aria-label="Risque de verglas">
      <path d="M12 1.5v21M2.9 6.75l18.2 10.5M2.9 17.25l18.2-10.5M9 3l3 3 3-3M9 21l3-3 3 3M2.7 10.8l4.1-1.05L5.7 5.7M21.3 13.2l-4.1 1.05 1.1 4.05M2.7 13.2l4.1 1.05-1.1 4.05M21.3 10.8l-4.1-1.05 1.1-4.05" />
    </svg>
    <span :class="{ cold: iceRisk }">{{ formatNumber(temperature, 1) }}<span class="unit">°C</span></span>
    <span class="time">{{ time ?? DASH }}</span>
  </p>
</template>

<style scoped>
.status {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  font-size: 38px;
}
.unit {
  margin-left: 6px;
  font-size: 26px;
}
.ice {
  width: 36px;
  height: 36px;
  margin-right: 12px;
  fill: none;
  stroke: var(--amber);
  stroke-width: 1.8;
}
.cold {
  color: var(--amber);
}
.time {
  min-width: 132px;
  margin-left: 28px;
  font-size: 52px;
  font-weight: 500;
  text-align: right;
}
</style>
