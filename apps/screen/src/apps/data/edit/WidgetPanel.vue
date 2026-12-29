<script setup lang="ts">
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus, SlidersHorizontal, Trash2, X } from 'lucide-vue-next'
import { computed } from 'vue'
import { readings } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import { moved, resized, type Area } from '../grid'
import { widgetRules, type Widget } from '../pages'
import { spanText, windows } from '../scale'

/** Edits the widget it is given. */
const { widget, others } = defineProps<{ widget: Widget; others: Widget[] }>()
defineEmits<{ pick: []; remove: []; close: [] }>()

const rules = computed(() => widgetRules[widget.kind])
const names = computed(() => widget.keys.map(key => readings[key].label).join(', '))
const moves = computed(() => ({
  left: moved(widget, -1, 0, others),
  right: moved(widget, 1, 0, others),
  up: moved(widget, 0, -1, others),
  down: moved(widget, 0, 1, others),
}))
const sizes = computed(() => ({
  narrower: resized(widget, -1, 0, rules.value.least, others),
  wider: resized(widget, 1, 0, rules.value.least, others),
  shorter: resized(widget, 0, -1, rules.value.least, others),
  taller: resized(widget, 0, 1, rules.value.least, others),
}))
const put = (area: Area | null) => Object.assign(widget, area)
</script>

<template>
  <div class="head">
    <h2>{{ rules.label }}</h2>
    <BaseButton :icon="X" label="Fermer" icon-only quiet @click="$emit('close')" />
  </div>
  <p class="names">{{ names || 'Mesures fixes' }}</p>

  <div v-if="widget.kind === 'curve'" class="choice">
    <button v-for="seconds in windows" :key="seconds" type="button" :class="{ on: widget.seconds === seconds }" @click="widget.seconds = seconds">{{ spanText(seconds) }}</button>
  </div>
  <div v-if="widget.kind === 'gauge'" class="choice">
    <button type="button" :class="{ on: widget.shape !== 'bar' }" @click="widget.shape = 'arc'">Cadran</button>
    <button type="button" :class="{ on: widget.shape === 'bar' }" @click="widget.shape = 'bar'">Barre</button>
  </div>

  <div class="line">
    <span>Place</span>
    <BaseButton :icon="ArrowLeft" label="Déplacer à gauche" icon-only :disabled="!moves.left" @click="put(moves.left)" />
    <BaseButton :icon="ArrowRight" label="Déplacer à droite" icon-only :disabled="!moves.right" @click="put(moves.right)" />
    <BaseButton :icon="ArrowUp" label="Monter" icon-only :disabled="!moves.up" @click="put(moves.up)" />
    <BaseButton :icon="ArrowDown" label="Descendre" icon-only :disabled="!moves.down" @click="put(moves.down)" />
  </div>
  <div class="line">
    <span>Largeur</span>
    <BaseButton :icon="Minus" label="Moins large" icon-only :disabled="!sizes.narrower" @click="put(sizes.narrower)" />
    <BaseButton :icon="Plus" label="Plus large" icon-only :disabled="!sizes.wider" @click="put(sizes.wider)" />
  </div>
  <div class="line">
    <span>Hauteur</span>
    <BaseButton :icon="Minus" label="Moins haut" icon-only :disabled="!sizes.shorter" @click="put(sizes.shorter)" />
    <BaseButton :icon="Plus" label="Plus haut" icon-only :disabled="!sizes.taller" @click="put(sizes.taller)" />
  </div>

  <div class="foot">
    <BaseButton v-if="rules.choice" class="grow" :icon="SlidersHorizontal" label="Mesures" @click="$emit('pick')" />
    <BaseButton class="grow" :icon="Trash2" label="Supprimer" @click="$emit('remove')" />
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: -16px -16px 0 0;
}
h2 {
  font-size: 30px;
  font-weight: 500;
}
.names {
  display: -webkit-box;
  overflow: hidden;
  margin-bottom: 14px;
  font-size: 23px;
  color: var(--text-dim);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.choice {
  display: flex;
  margin-bottom: 12px;
  border-radius: var(--radius);
  background: var(--button);
}
.choice button {
  flex: 1;
  height: 72px;
  padding: 0;
  font-size: 23px;
  font-weight: 500;
  white-space: nowrap;
}
.choice .on {
  color: var(--amber);
}
.line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.line span {
  flex: 1;
}
.foot {
  position: absolute;
  inset: auto 24px 20px;
  display: flex;
  gap: 10px;
}
.grow {
  flex: 1;
}
</style>
