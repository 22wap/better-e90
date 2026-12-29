<script setup lang="ts">
import type { CommandResult } from '@e90/protocol'
import { Trash2 } from 'lucide-vue-next'
import { ref, type Component } from 'vue'
import BaseButton from '../../../ui/BaseButton.vue'
import { useAction } from '../../../ui/use-action'
import SettingRow from './SettingRow.vue'

type Command = () => Promise<CommandResult> | void

/** One thing of a list (phone, network, address), what can be done with it, and how to remove it after a question asked in place. */
const { action, remove } = defineProps<{
  label: string
  detail?: string
  icon: Component
  active?: boolean
  action?: { label: string; run: Command }
  /** Shown while the action is running. */
  ongoing?: string
  remove?: { label: string; run: Command }
}>()

const { running, refusal, run } = useAction()
const asking = ref(false)

function start(command: Command) {
  asking.value = false
  const answer = command()
  if (answer) run(answer)
}
</script>

<template>
  <SettingRow v-if="asking && remove" :label="`${remove.label} ${label} ?`" :icon="icon">
    <BaseButton label="Annuler" quiet @click="asking = false" />
    <BaseButton class="danger" :label="remove.label" @click="start(remove.run)" />
  </SettingRow>
  <SettingRow
    v-else
    :label="label"
    :detail="refusal ?? (running && ongoing ? ongoing : detail)"
    :icon="icon"
    :active="active"
    :refused="refusal !== null"
  >
    <BaseButton v-if="action" :label="action.label" :disabled="running > 0" @click="start(action.run)" />
    <BaseButton v-if="remove" class="remove" :icon="Trash2" :label="`${remove.label} ${label}`" icon-only quiet @click="asking = true" />
  </SettingRow>
</template>

<style scoped>
button.remove {
  color: var(--text-dim);
}
button.danger {
  color: var(--red);
}
</style>
