<script setup lang="ts" generic="T extends string">
defineProps<{ label: string; options: readonly { value: T; label: string }[] }>()
const chosen = defineModel<T>({ required: true })
</script>

<template>
  <div class="choice" role="radiogroup" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === chosen"
      :class="{ chosen: option.value === chosen }"
      @click="chosen = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.choice {
  display: flex;
  gap: 4px;
  padding: 4px;
  border-radius: var(--radius);
  background: var(--panel);
}
button {
  flex: 1;
  height: var(--touch);
  border-radius: 7px;
  color: var(--text-dim);
  font-weight: 500;
}
.chosen {
  background: var(--button);
  color: var(--amber);
}
</style>
