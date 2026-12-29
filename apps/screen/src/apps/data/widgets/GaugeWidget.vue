<script setup lang="ts">
import { computed, type Ref } from 'vue'
import { needsCare, readings, useReadings } from '../../../car'
import { formatNumber } from '../../../ui/format'
import type { Widget } from '../pages'
import { shareOf } from '../scale'
import ArcScale from './ArcScale.vue'
import { innerSize } from './frame'

const { widget } = defineProps<{ widget: Widget }>()

const { value: valueOf } = useReadings()
const reading = readings[widget.keys[0]!]
const value = valueOf(reading.key) as Readonly<Ref<number | null>>
const target = widget.keys[1] && (valueOf(widget.keys[1]) as Readonly<Ref<number | null>>)
/** An arc needs some height. */
const arc = widget.shape !== 'bar' && widget.h > 1
const { width, height } = innerSize(widget)

/** In steps of less than a pixel, on the widest of them. */
const share = (value: number) => Math.round(shareOf(value, reading) * 2000) / 2000
const text = computed(() => formatNumber(value.value, reading.digits))
const known = computed(() => value.value !== null)
const aim = computed(() => target && formatNumber(target.value, reading.digits))
const from = share(0)
const at = computed(() => (value.value === null ? from : share(value.value)))
const care = computed(() => needsCare(reading, value.value))
const zones = [
  ...(reading.caution.below === undefined ? [] : [{ from: 0, to: share(reading.caution.below) }]),
  ...(reading.caution.above === undefined ? [] : [{ from: share(reading.caution.above), to: 1 }]),
]
const targetShare = computed(() => (target?.value == null ? null : share(target.value)))
const fill = computed(() => ({ transform: `translateX(${Math.min(at.value, from) * 100}%) scaleX(${Math.abs(at.value - from)})` }))
</script>

<template>
  <ArcScale v-if="arc" :width :height="height - 28" :from :at :target="targetShare" :zones :care :known :reading>
    {{ text }}
  </ArcScale>
  <div v-else class="bar" :class="{ low: widget.h === 1 }">
    <p class="figure" :class="{ care }">{{ text }}<small v-if="known">{{ reading.unit }}</small></p>
    <p v-if="target" class="aim">{{ readings[widget.keys[1]!].label }} <b>{{ aim }}</b></p>
    <div class="track">
      <div class="fill" :class="{ caring: care }" :style="fill" />
      <div v-for="zone in zones" :key="zone.from" class="zone" :style="{ left: `${zone.from * 100}%`, right: `${(1 - zone.to) * 100}%` }" />
      <div v-if="targetShare !== null" class="target" :style="{ transform: `translateX(${targetShare * 100}%)` }" />
      <div v-if="reading.min < 0" class="zero" :style="{ left: `${from * 100}%` }" />
    </div>
    <p v-if="widget.h > 1" class="ends"><span>{{ formatNumber(reading.min, reading.min % 1 ? 1 : 0) }}</span><span>{{ formatNumber(reading.max, reading.max % 1 ? 1 : 0) }}</span></p>
  </div>
</template>

<style scoped>
.bar {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: flex-end;
}
.figure {
  margin-bottom: auto;
  font-size: 76px;
  line-height: 1.1;
  font-weight: 500;
  white-space: nowrap;
}
small {
  margin-left: 10px;
  font-size: var(--type-body);
  font-weight: 400;
  color: var(--text-dim);
}
.low .figure {
  position: absolute;
  right: 0;
  bottom: 22px;
  font-size: 44px;
  line-height: 48px;
}
.aim {
  position: absolute;
  top: 34px;
  right: 0;
  color: var(--text-dim);
}
.low .aim {
  display: none;
}
.aim b {
  margin-left: 8px;
  font-size: var(--type-value);
  font-weight: 500;
  color: var(--text);
}
.track {
  position: relative;
  height: 12px;
  overflow: hidden;
  background: var(--line);
}
.fill {
  height: 100%;
  background: var(--text);
  transform-origin: left;
}
.caring {
  background: var(--amber);
}
.care {
  color: var(--amber);
}
.zone {
  position: absolute;
  bottom: 0;
  height: 4px;
  background: var(--red);
}
.target {
  position: absolute;
  inset: 0;
}
.target::before {
  content: '';
  position: absolute;
  left: -2px;
  width: 4px;
  height: 100%;
  background: var(--amber);
}
.zero {
  position: absolute;
  top: 0;
  width: 2px;
  height: 100%;
  background: var(--text-dim);
}
.ends {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 20px;
  line-height: 24px;
  color: var(--text-dim);
}
</style>
