<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import BaseButton from '../../../ui/BaseButton.vue'
import ScreenKeyboard from '../../../ui/ScreenKeyboard.vue'

/** Covers the settings while something is typed. */
defineProps<{ title: string; hint?: string; /** The hint says what is wrong. */ wrong?: boolean }>()
const text = defineModel<string>({ required: true })
const emit = defineEmits<{ submit: []; cancel: [] }>()
</script>

<template>
  <Teleport to=".settings">
    <div class="typing">
      <header>
        <BaseButton :icon="ArrowLeft" label="Retour" icon-only quiet @click="emit('cancel')" />
        <h2>{{ title }}</h2>
        <p class="hint" :class="{ wrong }">{{ hint }}</p>
      </header>
      <input v-model="text" type="text" inputmode="none" autocomplete="off" spellcheck="false" :aria-label="title" />
      <ScreenKeyboard v-model="text" class="keyboard" submit-label="Enregistrer" @submit="emit('submit')" />
    </div>
  </Teleport>
</template>

<style scoped>
.typing {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--space-3) 0;
  background: var(--background);
}
.typing > * {
  width: 1120px;
}
header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
h2 {
  font-size: var(--type-value);
  font-weight: 500;
}
.hint {
  flex: 1;
  color: var(--text-dim);
  text-align: right;
}
.wrong {
  color: var(--red);
}
input {
  height: 80px;
  margin-top: var(--space-2);
  padding: 0 var(--space-3);
  border: 0;
  outline: none;
  border-radius: var(--radius);
  background: var(--button);
  color: inherit;
  font: 500 var(--type-value) / 1.2 Barlow, sans-serif;
}
.keyboard {
  margin-top: auto;
}
</style>
