<script setup lang="ts">
import { computed, type Ref } from 'vue'
import type { Reading } from '../../../car'
import { formatNumber } from '../../../ui/format'

const { reading, live, held = undefined } = defineProps<{
  reading: Reading
  live: Readonly<Ref<number | null>>
  /** Of another moment, shown instead. */
  held?: number | null
  /** Of its line, when there are several to tell apart. */
  colour?: string
  /** Its name above its value. */
  tall: boolean
}>()

const value = computed(() => (held === undefined ? live.value : held))
const text = computed(() => formatNumber(value.value, reading.digits))
const known = computed(() => value.value !== null)
</script>

<!-- What a curve is and how much it says now. Apart, so that a value that changes does not draw the axes again. -->
<template>
  <p class="entry" :class="{ tall }">
    <span class="name"><i v-if="colour" :style="{ background: colour }" />{{ reading.label }}</span>
    <span class="figure">{{ text }}<small v-if="tall && known">{{ reading.unit }}</small></span>
  </p>
</template>

<style scoped>
.entry {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
  white-space: nowrap;
}
.tall {
  display: block;
  min-height: 0;
}
.tall + .tall {
  margin-top: 8px;
}
.name {
  display: block;
  overflow: hidden;
  font-size: var(--type-caption);
  color: var(--text-dim);
  text-overflow: ellipsis;
}
.name i {
  display: inline-block;
  width: 16px;
  height: 4px;
  margin-right: 8px;
  border-radius: 2px;
  vertical-align: 5px;
}
.figure {
  font-size: 24px;
  font-weight: 500;
}
.tall .figure {
  font-size: 40px;
  line-height: 44px;
}
small {
  margin-left: 6px;
  font-size: var(--type-caption);
  font-weight: 400;
  color: var(--text-dim);
}
</style>
