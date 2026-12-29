<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import BaseButton from '../ui/BaseButton.vue'

const emit = defineEmits<{ back: [] }>()
</script>

<!-- The first line of the panel, the same whether one looks around or types: the way back, then what is looked for. -->
<template>
  <div class="head">
    <BaseButton label="Retour" :icon="ArrowLeft" icon-only @click="emit('back')" />
    <slot />
  </div>
</template>

<style scoped>
.head {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-2);
}
</style>
