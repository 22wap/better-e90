<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { ref } from 'vue'
import { readings, useReadings } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import { formatNumber } from '../../../ui/format'
import type { Widget } from '../pages'

const { widget } = defineProps<{ widget: Widget }>()

const { value, history } = useReadings()
const forgotten = ref(0)
const rows = widget.keys.map(key => ({ reading: readings[key], value: value(key), history: history(key) }))

/** A history is not reactive: what moves is the value it follows. */
function peak({ reading, value, history }: (typeof rows)[number]) {
  void value.value
  void forgotten.value
  return formatNumber(Number.isNaN(history.highest) ? null : history.highest, reading.digits)
}
function forget() {
  rows.forEach(({ history }) => history.forgetPeaks())
  forgotten.value++
}
</script>

<template>
  <BaseButton class="corner" :icon="RotateCcw" label="Remettre à zéro" icon-only quiet @click="forget" />
  <ul class="rows">
    <li v-for="row in rows" :key="row.reading.key">
      <span class="name">{{ row.reading.label }}</span>
      <span class="reading">{{ peak(row) }}<small>{{ row.reading.unit }}</small></span>
    </li>
  </ul>
</template>
