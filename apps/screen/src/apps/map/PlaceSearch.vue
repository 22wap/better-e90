<script setup lang="ts">
import { ArrowLeft, MapPin } from 'lucide-vue-next'
import { onMounted, useTemplateRef } from 'vue'
import { usePosition } from '../../device'
import type { Place } from '../../navigation'
import { formatDistance } from '../../navigation/format'
import { metresBetween } from '../../navigation/geometry'
import BaseButton from '../../ui/BaseButton.vue'
import PlaceRow from './PlaceRow.vue'
import ScreenKeyboard from './ScreenKeyboard.vue'
import { usePlaceSearch } from './use-place-search'

/** Fills an app (1816 x 720). What is put inside shows until something is typed. */
const { placeholder = 'Adresse ou lieu' } = defineProps<{ placeholder?: string }>()
const emit = defineEmits<{ pick: [place: Place]; cancel: [] }>()

const { text, places, failed } = usePlaceSearch()
const { position } = usePosition()
const field = useTemplateRef('field')
onMounted(() => field.value?.focus())

const away = ({ longitude, latitude }: Place) =>
  position.value && formatDistance(metresBetween([position.value.longitude, position.value.latitude], [longitude, latitude]))
</script>

<template>
  <div class="search">
    <div class="list">
      <div class="field">
        <BaseButton class="back" label="Retour" :icon="ArrowLeft" icon-only quiet @click="emit('cancel')" />
        <input ref="field" v-model="text" inputmode="none" autocomplete="off" spellcheck="false" :placeholder="placeholder" :aria-label="placeholder" />
      </div>
      <div class="results">
        <p v-if="failed" class="empty">Recherche indisponible</p>
        <slot v-else-if="!places" />
        <p v-else-if="!places.length" class="empty">Aucun résultat</p>
        <template v-else>
          <PlaceRow
            v-for="place in places"
            :key="`${place.longitude} ${place.latitude} ${place.name}`"
            :icon="MapPin"
            :name="place.name"
            :detail="place.detail"
            :aside="away(place)"
            @click="emit('pick', place)"
          />
        </template>
      </div>
    </div>
    <div class="keys">
      <ScreenKeyboard v-model="text" @submit="places?.[0] && emit('pick', places[0])" submit-label="Premier résultat" />
    </div>
  </div>
</template>

<style scoped>
.search {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.list,
.keys {
  position: absolute;
  bottom: 0;
  background: var(--background);
  pointer-events: auto;
}
.list {
  top: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  width: 608px;
  padding: var(--space-3) var(--space-3) 0;
  border-right: 1px solid var(--line);
}
.field {
  display: flex;
  flex: none;
  align-items: center;
  height: 80px;
  border-bottom: 2px solid var(--text-dim);
}
/* The arrow stands above the icons of the list. */
.back {
  margin-left: -13px;
}
input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 var(--space-1);
  border: 0;
  outline: 0;
  background: none;
  color: var(--text);
  caret-color: var(--amber);
  font: inherit;
  font-size: var(--type-value);
}
input::placeholder {
  color: var(--text-dim);
}
.results {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: none;
}
.empty {
  padding: var(--space-3) var(--space-1);
  color: var(--text-dim);
}
.keys {
  right: 0;
  left: 608px;
  display: grid;
  place-items: center;
  height: 480px;
  border-top: 1px solid var(--line);
}
</style>
