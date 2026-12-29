<script setup lang="ts" generic="T extends string">
import { Check } from 'lucide-vue-next'
import SettingRow from './SettingRow.vue'

/** One choice among a few that need a word of explanation. */
defineProps<{ label: string; options: readonly { value: T; label: string; detail?: string }[]; chosen: T }>()
const emit = defineEmits<{ choose: [value: T] }>()
</script>

<template>
  <div role="radiogroup" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === chosen"
      :class="{ chosen: option.value === chosen }"
      @click="emit('choose', option.value)"
    >
      <SettingRow :label="option.label" :detail="option.detail">
        <Check v-if="option.value === chosen" :size="32" :stroke-width="1.75" aria-hidden="true" />
      </SettingRow>
    </button>
  </div>
</template>

<style scoped>
button {
  display: block;
  width: 100%;
  padding: 0;
}
.chosen {
  color: var(--amber);
}
</style>
