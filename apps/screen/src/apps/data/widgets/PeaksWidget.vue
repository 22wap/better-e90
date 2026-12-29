<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { readings, useReadings } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import { formatNumber } from '../../../ui/format'
import type { Widget } from '../pages'

const { widget } = defineProps<{ widget: Widget }>()

const { value, history } = useReadings()
const forgotten = ref(0)
const rows = widget.keys.map(key => {
  const reading = readings[key]
  const current = value(key)
  const past = history(key)
  return {
    reading,
    history: past,
    /** A history is not reactive: what moves is the value it follows. */
    peak: computed(() => {
      void current.value
      void forgotten.value
      return formatNumber(Number.isNaN(past.highest) ? null : past.highest, reading.digits)
    }),
  }
})
function forget() {
  rows.forEach(({ history }) => history.forgetPeaks())
  forgotten.value++
}
</script>

<template>
  <BaseButton class="corner" :icon="RotateCcw" label="Remettre à zéro" icon-only quiet @click="forget" />
  <ul class="rows">
    <li v-for="{ reading, peak } in rows" :key="reading.key">
      <span class="name">{{ reading.label }}</span>
      <span class="reading">{{ peak.value }}<small>{{ reading.unit }}</small></span>
    </li>
  </ul>
</template>
