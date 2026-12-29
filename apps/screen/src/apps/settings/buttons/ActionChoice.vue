<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import type { ButtonAction } from '../../../preferences/preferences'
import { nothing, sameAction, type Family } from './button-actions'

const { families, current } = defineProps<{ families: Family[]; current: ButtonAction }>()
const emit = defineEmits<{ choose: [action: ButtonAction] }>()

const isCurrent = (action: ButtonAction) => sameAction(action, current)
const holdsCurrent = ({ choices }: Family) => choices.some(({ action }) => isCurrent(action))

const opened = ref((families.find(holdsCurrent) ?? families[0]!).name)
const shown = computed(() => families.find(({ name }) => name === opened.value)!)
</script>

<template>
  <div class="choice">
    <nav aria-label="Familles">
      <button v-for="family in families" :key="family.name" type="button" :class="{ opened: family.name === opened }" @click="opened = family.name">
        <component :is="family.icon" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
        <span class="label">{{ family.label }}</span>
        <span v-if="holdsCurrent(family)" class="dot" />
      </button>
      <button type="button" class="nothing" :class="{ chosen: isCurrent(nothing.action) }" @click="emit('choose', nothing.action)">
        <component :is="nothing.icon" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
        <span class="label">{{ nothing.label }}</span>
        <Check v-if="isCurrent(nothing.action)" :size="28" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </nav>
    <div :key="shown.name" class="choices">
      <button
        v-for="{ action, label, detail, icon } in shown.choices"
        :key="label + detail"
        type="button"
        :aria-pressed="isCurrent(action)"
        :class="{ chosen: isCurrent(action) }"
        @click="emit('choose', action)"
      >
        <component :is="icon" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
        <span class="text">
          <span class="label">{{ label }}</span>
          <span v-if="detail" class="detail">{{ detail }}</span>
        </span>
        <Check v-if="isCurrent(action)" :size="28" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.choice {
  display: grid;
  grid-template-columns: 336px 1fr;
  gap: var(--space-5);
  min-height: 0;
}
nav {
  display: flex;
  flex-direction: column;
}
button {
  display: flex;
  align-items: center;
  gap: 20px;
  text-align: left;
}
nav button {
  height: 78px;
  padding: 0 20px;
  border-radius: var(--radius);
}
.opened {
  background: var(--button);
}
.nothing {
  margin-top: auto;
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.label {
  font-weight: 500;
}
nav .label,
.text {
  flex: 1;
  min-width: 0;
}
.text > * {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.detail {
  font-size: var(--type-caption);
  color: var(--text-dim);
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--amber);
}
.choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: 92px;
  align-content: start;
  column-gap: var(--space-4);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}
.choices button {
  padding: 0;
  border-bottom: 1px solid var(--line);
}
.chosen,
.chosen .icon {
  color: var(--amber);
}
</style>
