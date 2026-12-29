<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDangers } from '../../../danger'
import type { Outcome } from '../../../danger/update'
import BaseButton from '../../../ui/BaseButton.vue'
import { formatNumber } from '../../../ui/format'
import SettingGroup from '../controls/SettingGroup.vue'
import SettingRow from '../controls/SettingRow.vue'

const problems: Partial<Record<Outcome, string>> = {
  offline: 'Pas de réseau',
  unreachable: 'Serveur indisponible, réessayez plus tard',
  unusable: 'Données reçues inutilisables, rien n’a changé',
  unsaved: 'Enregistrement impossible, rien n’a changé',
}

const { onBoard, update } = useDangers()
/** What the last touch led to. Forgotten with the page. */
const outcome = ref<Outcome | null>(null)
const problem = computed(() => (outcome.value && problems[outcome.value]) ?? null)
const upToDate = computed(() => outcome.value === 'current' || outcome.value === 'updated')

const label = computed(() => {
  if (update!.running.value === 'searching') return 'Recherche…'
  if (update!.running.value === 'updating') return 'Mise à jour…'
  return update!.found.value ? 'Mettre à jour' : 'Chercher une mise à jour'
})

const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1)
const describe = (date: string, count: number) => `${day.format(new Date(date))}, ${formatNumber(count)} zones`

async function touch() {
  const { found, search, install } = update!
  outcome.value = null
  outcome.value = await (found.value ? install() : search())
}

onMounted(() => update?.lookOnceADay())
</script>

<template>
  <SettingGroup v-if="onBoard !== undefined" title="Données à bord">
    <template v-if="update" #aside
      ><BaseButton class="action" :label="label" :disabled="update.running.value !== null" @click="touch"
    /></template>
    <SettingRow v-if="onBoard" :label="capital(onBoard.source.name)" :detail="describe(onBoard.source.date, onBoard.count)">
      <span v-if="upToDate" class="state" role="status">À jour</span>
    </SettingRow>
    <SettingRow v-else label="Aucune zone de danger" />
    <SettingRow
      v-if="update?.found.value"
      :label="capital(update.found.value.source)"
      :detail="problem ?? describe(update.found.value.date, update.found.value.count)"
      :refused="problem !== null"
    >
      <span class="state">Disponible</span>
    </SettingRow>
    <p v-else-if="problem" class="note refused" role="status">{{ problem }}</p>
  </SettingGroup>
</template>

<style scoped>
/* As wide as its longest label: it does not shrink under the finger. */
.action {
  min-width: 292px;
}
.state {
  flex: none;
  color: var(--text-dim);
}
</style>
