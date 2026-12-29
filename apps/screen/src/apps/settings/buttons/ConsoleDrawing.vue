<script setup lang="ts">
import type { ButtonName } from '../../../preferences/preferences'
import ActionLabel from './ActionLabel.vue'
import type { Choice } from './button-actions'

defineProps<{ describe: (button: ButtonName) => Choice; names: Record<ButtonName, string> }>()
const emit = defineEmits<{ choose: [button: ButtonName] }>()

/** Outlines of a key 220 wide: the row is rounded at its two ends only. */
const first = 'M219 1 H21 Q1 1 1 21 V67 Q1 87 21 87 H219 Z'
const between = 'M1 1 H219 V87 H1 Z'
const last = 'M1 1 H199 Q219 1 219 21 V67 Q219 87 199 87 H1 Z'
const keys = [
  { number: 1, name: 'console1', shape: first },
  { number: 2, name: 'console2', shape: between },
  { number: 3, name: 'console3', shape: between },
  { number: 4, name: 'console4', shape: between },
  { number: 5, name: null, shape: between },
  { number: 6, name: 'console6', shape: last },
] as const
</script>

<!-- The row of six keys under the air conditioning. -->
<template>
  <div class="console">
    <component
      :is="name ? 'button' : 'div'"
      v-for="{ number, name, shape } in keys"
      :key="number"
      :type="name ? 'button' : undefined"
      class="key"
      :class="{ foreign: !name }"
      :aria-label="name ? `${names[name]} : ${describe(name).label}` : undefined"
      @click="name && emit('choose', name)"
    >
      <svg viewBox="0 0 220 88" width="220" height="88">
        <path :d="shape" />
        <path class="lamp" d="M96 18 H124" />
        <text x="110" y="62">{{ number }}</text>
      </svg>
      <ActionLabel v-if="name" class="action" :choice="describe(name)" />
      <span v-else class="action">Stop-start</span>
      <span v-if="number === 1" class="more">Appui long : éteint l’écran</span>
      <span v-else-if="!name" class="more">Reste à la voiture</span>
    </component>
  </div>
</template>

<style scoped>
.console {
  display: grid;
  grid-template-columns: repeat(6, 220px);
}
.key {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 172px;
  padding: 0;
  text-align: center;
}
svg {
  display: block;
  flex: none;
  fill: var(--button);
  stroke: #3a3d42;
  stroke-width: 1.5;
}
text {
  fill: var(--text);
  stroke: none;
  font-size: var(--type-value);
  font-weight: 500;
  text-anchor: middle;
}
.lamp {
  stroke-width: 3;
}
button.key:active text {
  fill: var(--amber);
}
.action {
  max-width: 212px;
  margin-top: 14px;
  font-weight: 500;
}
.more {
  font-size: 20px;
  color: var(--text-dim);
}
.foreign svg {
  fill: var(--panel);
}
.foreign text {
  fill: #5c5f63;
}
.foreign .action {
  color: var(--text-dim);
}
</style>
