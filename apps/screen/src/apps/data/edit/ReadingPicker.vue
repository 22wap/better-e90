<script setup lang="ts">
import { Check, Search, X } from 'lucide-vue-next'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { readingDomains, readings, useReadings, type Reading, type ReadingDomain, type ReadingKey } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import ScreenKeyboard from '../../../ui/ScreenKeyboard.vue'
import { isChoosable, widgetRules, type WidgetKind } from '../pages'
import { readingText, searchReadings, unitOf } from '../reading-text'

const props = defineProps<{ kind: WidgetKind; keys: ReadingKey[] }>()
const emit = defineEmits<{ picked: [keys: ReadingKey[]]; cancel: [] }>()

const { label, choice } = widgetRules[props.kind]
const { min, max, numbersOnly } = choice!
const { value } = useReadings()

const chosen = ref<ReadingKey[]>([...props.keys])
const domain = ref<ReadingDomain>(readings[props.keys[0] ?? 'drive.speed'].domain)
const query = ref('')
const typing = ref(false)

const domains = (Object.keys(readingDomains) as ReadingDomain[]).filter(name => Object.values(readings).some(reading => reading.domain === name && isChoosable(reading, numbersOnly)))
const shown = computed(() =>
  searchReadings(query.value, readingDomains).filter(reading => isChoosable(reading, numbersOnly) && (query.value || reading.domain === domain.value)),
)
const summary = computed(() => {
  if (props.kind === 'gauge') return 'La mesure, puis si besoin sa valeur visée'
  return max === 1 ? 'Une mesure' : `Jusqu’à ${max} mesures`
})

const list = useTemplateRef('list')
watch([domain, query], () => list.value!.scrollTo(0, 0))

function open(name: ReadingDomain) {
  domain.value = name
  query.value = ''
  typing.value = false
}
function toggle({ key }: Reading) {
  if (max === 1) return emit('picked', [key])
  if (chosen.value.includes(key)) chosen.value = chosen.value.filter(other => other !== key)
  else if (chosen.value.length < max) chosen.value.push(key)
}
</script>

<template>
  <div class="picker">
    <header>
      <BaseButton label="Annuler" quiet @click="emit('cancel')" />
      <p class="title">{{ label }}<small>{{ summary }}</small></p>
      <button type="button" class="search" :class="{ typing }" @click="typing = true">
        <Search :size="28" :stroke-width="1.75" /><span :class="{ empty: !query }">{{ query || 'Rechercher' }}</span>
      </button>
      <BaseButton v-if="query" :icon="X" label="Effacer la recherche" icon-only quiet @click="query = ''" />
      <BaseButton v-if="max > 1" label="Valider" active quiet :disabled="chosen.length < min" @click="emit('picked', chosen)" />
    </header>

    <div class="domains">
      <button v-for="name in domains" :key="name" type="button" :class="{ on: !query && domain === name }" @click="open(name)">{{ readingDomains[name] }}</button>
    </div>

    <div ref="list" class="list" :class="{ short: typing }">
      <button
        v-for="reading in shown"
        :key="reading.key"
        type="button"
        class="reading"
        :class="{ on: chosen.includes(reading.key), full: chosen.length === max && max > 1 }"
        @click="toggle(reading)"
      >
        <span class="rank"><template v-if="chosen.includes(reading.key)"><template v-if="max > 1">{{ chosen.indexOf(reading.key) + 1 }}</template><Check v-else :size="26" /></template></span>
        <span class="name">{{ reading.fullName }}<small v-if="query">{{ readingDomains[reading.domain] }}</small></span>
        <span class="now">{{ readingText(reading, value(reading.key).value) }}<small v-if="value(reading.key).value !== null">{{ unitOf(reading) }}</small></span>
      </button>
      <p v-if="shown.length === 0" class="none">Aucune mesure de ce nom</p>
    </div>

    <ScreenKeyboard v-if="typing" v-model="query" class="keyboard" submit-label="Fermer" @submit="typing = false" />
  </div>
</template>

<style scoped>
.picker {
  position: absolute;
  inset: 0;
  background: var(--background);
}
header {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 72px;
  border-bottom: 1px solid var(--line);
}
.title {
  flex: 1;
  font-size: 28px;
  font-weight: 500;
}
.title small {
  margin-left: 16px;
  font-size: 23px;
  font-weight: 400;
  color: var(--text-dim);
}
.search {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 460px;
  height: 72px;
  padding: 0 20px;
  border-left: 1px solid var(--line);
  border-right: 1px solid var(--line);
  color: var(--text);
  text-align: left;
}
.typing {
  color: var(--amber);
}
.search span {
  overflow: hidden;
  color: var(--text);
  white-space: nowrap;
}
.search .empty {
  color: var(--text-dim);
}
.domains {
  position: absolute;
  inset: 72px auto 0 0;
  width: 260px;
  overflow-y: auto;
  border-right: 1px solid var(--line);
  scrollbar-width: none;
}
.domains button {
  display: block;
  width: 100%;
  height: 72px;
  padding: 0 24px;
  color: var(--text-dim);
  font-weight: 500;
  text-align: left;
}
.domains .on {
  color: var(--amber);
}
.list {
  position: absolute;
  inset: 72px 0 0 260px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-content: start;
  padding: 0 24px;
  overflow-y: auto;
  scrollbar-width: none;
}
.short {
  bottom: 432px;
}
.reading {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 72px;
  padding: 0 16px 0 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.rank {
  width: 28px;
  font-size: 26px;
  font-weight: 600;
  text-align: center;
}
.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.now {
  color: var(--text-dim);
  white-space: nowrap;
}
.name small {
  margin-left: 12px;
  color: var(--text-dim);
}
.now small {
  margin-left: 6px;
  font-size: var(--type-caption);
}
.on .rank,
.on .name {
  color: var(--amber);
}
.full:not(.on) {
  opacity: 0.4;
}
.none {
  padding: 24px;
  color: var(--text-dim);
}
.keyboard {
  position: absolute;
  bottom: 0;
  left: 478px;
}
</style>
