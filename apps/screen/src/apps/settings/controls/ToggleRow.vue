<script setup lang="ts">
import type { CommandResult } from '@e90/protocol'
import { computed, ref } from 'vue'
import { useAction } from '../../../ui/use-action'
import SettingRow from './SettingRow.vue'

const { on, set } = defineProps<{
  label: string
  detail?: string | null
  on: boolean
  /** A preference changes at once; the head unit answers. */
  set: (on: boolean) => Promise<CommandResult> | void
}>()

const { refusal, run } = useAction()
/** Asked, not confirmed yet: the switch follows the finger. */
const wanted = ref<boolean | null>(null)
const shown = computed(() => wanted.value ?? on)

async function toggle() {
  const next = !shown.value
  const command = set(next)
  if (!command) return
  wanted.value = next
  await run(command)
  wanted.value = null
}
</script>

<template>
  <button type="button" role="switch" :aria-checked="shown" @click="toggle">
    <SettingRow :label="label" :detail="refusal ?? detail" :refused="refusal !== null">
      <span class="track" :class="{ on: shown }"><span class="thumb" /></span>
    </SettingRow>
  </button>
</template>

<style scoped>
button {
  display: block;
  width: 100%;
  padding: 0;
}
.track {
  flex: none;
  width: 84px;
  height: 46px;
  border-radius: 23px;
  background: #3a3d42;
  transition: background-color var(--quick);
}
.thumb {
  display: block;
  width: 38px;
  height: 38px;
  margin: 4px;
  border-radius: 50%;
  background: var(--text);
  transition: transform var(--quick) var(--ease-out);
}
.on {
  background: var(--amber);
}
.on .thumb {
  transform: translateX(38px);
}
</style>
