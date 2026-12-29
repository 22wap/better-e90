<script setup lang="ts">
import { ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import type { ReadingKey } from '../../../car'
import { useStage } from '../../../stage/stage'
import BaseButton from '../../../ui/BaseButton.vue'
import ScreenKeyboard from '../../../ui/ScreenKeyboard.vue'
import { COLUMNS, isFree, placeAt, ROWS, type Area } from '../grid'
import { titleOf, usePages, widgetRules, type Page, type Widget, type WidgetKind } from '../pages'
import { shippedPages } from '../shipped'
import ReadingPicker from './ReadingPicker.vue'
import { widgetIcons } from './widget-icons'
import WidgetPanel from './WidgetPanel.vue'

const props = defineProps<{ page: number }>()
const emit = defineEmits<{ close: [] }>()

const CELL = { width: 111, height: 104 }
const NAME_LENGTH = 24

const saved = usePages()
const stage = useStage()
/** Nothing changes for real before « Enregistrer ». */
const draft = ref(JSON.parse(JSON.stringify(saved.value)) as Page[])
const current = ref(props.page)
const page = computed(() => draft.value.find(({ id }) => id === current.value)!)
const index = computed(() => draft.value.indexOf(page.value))

const selected = ref<number | null>(null)
const widget = computed(() => page.value.widgets.find(({ id }) => id === selected.value) ?? null)
/** The empty cell where something is about to be added. */
const cell = ref<{ x: number; y: number } | null>(null)

const cells = computed(() =>
  Array.from({ length: COLUMNS * ROWS }, (_, at) => ({ x: at % COLUMNS, y: Math.floor(at / COLUMNS) })).filter(({ x, y }) => isFree({ x, y, w: 1, h: 1 }, page.value.widgets)),
)
const boxOf = ({ x, y, w, h }: Area) => ({
  left: `${x * CELL.width}px`,
  top: `${y * CELL.height}px`,
  width: `${w * CELL.width}px`,
  height: `${h * CELL.height}px`,
})

const kinds = Object.keys(widgetRules) as WidgetKind[]
const roomFor = (kind: WidgetKind) => (cell.value ? placeAt(cell.value, widgetRules[kind].usual, widgetRules[kind].least, page.value.widgets) : null)

/** Values being chosen: for a widget of the page, or for a new one of this kind. */
const picking = ref<{ kind: WidgetKind; keys: ReadingKey[]; for: Widget | null } | null>(null)
const nextId = (items: readonly { id: number }[]) => Math.max(0, ...items.map(({ id }) => id)) + 1

function select(id: number | null) {
  selected.value = id
  cell.value = null
}
function aim(at: { x: number; y: number }) {
  selected.value = null
  cell.value = at
}
function add(kind: WidgetKind, keys: ReadingKey[]) {
  const id = nextId(page.value.widgets)
  page.value.widgets.push({ id, kind, keys, ...roomFor(kind)!, ...(kind === 'gauge' && { shape: 'arc' }), ...(kind === 'curve' && { seconds: 60 }) })
  select(id)
}
function choose(kind: WidgetKind) {
  if (widgetRules[kind].choice) picking.value = { kind, keys: [], for: null }
  else add(kind, [])
}
function picked(keys: ReadingKey[]) {
  const { kind, for: target } = picking.value!
  if (target) {
    target.keys = keys
    // A shipped title says what the shipped values were.
    delete target.title
  } else add(kind, keys)
  picking.value = null
}
function remove() {
  page.value.widgets = page.value.widgets.filter(({ id }) => id !== selected.value)
  select(null)
}

function show(id: number) {
  current.value = id
  select(null)
}
const naming = ref<{ text: string; isNew: boolean } | null>(null)
function name() {
  const text = naming.value!.text.trim().slice(0, NAME_LENGTH)
  if (!text) return
  if (naming.value!.isNew) {
    const id = nextId(draft.value)
    draft.value.push({ id, name: text, widgets: [] })
    show(id)
  } else page.value.name = text
  naming.value = null
}
function shift(by: 1 | -1) {
  const at = index.value
  const [taken] = draft.value.splice(at, 1)
  draft.value.splice(at + by, 0, taken!)
}
function removePage() {
  const at = index.value
  const next = draft.value[at + 1] ?? draft.value[at - 1]!
  draft.value = draft.value.filter(({ id }) => id !== current.value)
  show(next.id)
}
function reset() {
  draft.value = shippedPages()
  show(draft.value[0]!.id)
}
function save() {
  saved.value = draft.value
  stage.open('data', String(current.value))
  emit('close')
}
</script>

<template>
  <div class="editor">
    <header>
      <BaseButton label="Annuler" quiet @click="emit('close')" />
      <div class="names">
        <button v-for="item in draft" :key="item.id" type="button" class="name" :class="{ current: item.id === page.id }" @click="show(item.id)">{{ item.name }}</button>
        <BaseButton :icon="Plus" label="Ajouter une page" icon-only quiet @click="naming = { text: '', isNew: true }" />
      </div>
      <BaseButton label="Enregistrer" active quiet @click="save" />
    </header>

    <div class="grid" :style="{ width: `${COLUMNS * CELL.width}px`, height: `${ROWS * CELL.height}px` }">
      <button
        v-for="free in cells"
        :key="`${free.x} ${free.y}`"
        type="button"
        class="cell"
        :class="{ aimed: cell?.x === free.x && cell.y === free.y }"
        :aria-label="`Ajouter colonne ${free.x + 1}, ligne ${free.y + 1}`"
        :style="boxOf({ ...free, w: 1, h: 1 })"
        @click="aim(free)"
      >
        <Plus :size="28" :stroke-width="1.75" />
      </button>
      <button v-for="item in page.widgets" :key="item.id" type="button" class="block" :class="{ chosen: item.id === selected }" :style="boxOf(item)" @click="select(item.id)">
        <span>
          <component :is="widgetIcons[item.kind]" :size="30" :stroke-width="1.75" />
          <b>{{ titleOf(item) }}</b>
        </span>
      </button>
    </div>

    <aside>
      <WidgetPanel v-if="widget" :widget :others="page.widgets.filter(({ id }) => id !== selected)" @pick="picking = { kind: widget.kind, keys: [...widget.keys], for: widget }" @remove="remove" @close="select(null)" />

      <template v-else-if="cell">
        <h2>Ajouter ici</h2>
        <div class="kinds">
          <button v-for="kind in kinds" :key="kind" type="button" class="kind" :disabled="!roomFor(kind)" @click="choose(kind)">
            <component :is="widgetIcons[kind]" :size="30" :stroke-width="1.75" />{{ widgetRules[kind].label }}
          </button>
        </div>
        <p class="help">En gris : il manque de la place autour de cette case.</p>
      </template>

      <template v-else>
        <h2>{{ page.name }}</h2>
        <p class="help">Touchez un bloc pour le régler, ou une case vide pour en ajouter un.</p>
        <div class="tools">
          <BaseButton class="wide" :icon="Pencil" label="Renommer la page" @click="naming = { text: page.name, isNew: false }" />
          <BaseButton :icon="ChevronLeft" label="À gauche" :disabled="index === 0" @click="shift(-1)" />
          <BaseButton :icon="ChevronRight" label="À droite" :disabled="index === draft.length - 1" @click="shift(1)" />
          <BaseButton class="wide" :icon="Trash2" label="Supprimer la page" :disabled="draft.length === 1" @click="removePage" />
          <BaseButton class="wide" :icon="RotateCcw" label="Revenir aux pages d’origine" @click="reset" />
        </div>
      </template>
    </aside>

    <ReadingPicker v-if="picking" :kind="picking.kind" :keys="picking.keys" @picked="picked" @cancel="picking = null" />

    <div v-if="naming" class="naming">
      <div class="field">
        <p>{{ naming.text || 'Nom de la page' }}</p>
        <BaseButton label="Annuler" quiet @click="naming = null" />
      </div>
      <ScreenKeyboard v-model="naming.text" submit-label="Valider" @submit="name" />
    </div>
  </div>
</template>

<style scoped>
.editor {
  position: absolute;
  inset: 0;
}
header {
  display: flex;
  gap: 16px;
  height: 72px;
  border-bottom: 1px solid var(--line);
}
.names {
  display: flex;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}
.name {
  flex: none;
  padding: 0 20px;
  color: var(--text-dim);
  font-size: 24px;
  font-weight: 500;
}
.name.current {
  color: var(--amber);
}
.grid {
  position: absolute;
  top: 84px;
  left: 16px;
}
.cell {
  position: absolute;
  color: #55585e;
}
.cell::before {
  content: '';
  position: absolute;
  inset: 3px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.aimed {
  color: var(--amber);
}
.aimed::before {
  border-color: var(--amber);
}
.block {
  position: absolute;
  padding: 3px;
}
.block span {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 100%;
  padding: 8px;
  border: 2px solid transparent;
  border-radius: 6px;
  background: var(--button);
  color: var(--text-dim);
}
.block b {
  max-width: 100%;
  overflow: hidden;
  font-size: 22px;
  font-weight: 500;
  color: var(--text);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.block.chosen span {
  border-color: var(--amber);
  color: var(--amber);
}
aside {
  position: absolute;
  inset: 72px 0 0 auto;
  width: 440px;
  padding: 20px 24px;
  border-left: 1px solid var(--line);
}
h2 {
  overflow: hidden;
  margin-bottom: 12px;
  font-size: 30px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.help {
  font-size: 23px;
  color: var(--text-dim);
}
.kinds,
.tools {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 16px 0;
}
.wide {
  grid-column: span 2;
}
.kind {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 80px;
  padding: 0 12px;
  border-radius: var(--radius);
  background: var(--button);
  font-size: 22px;
  font-weight: 500;
  line-height: 1.1;
  text-align: left;
}
.kind svg {
  flex: none;
}
.kind:disabled {
  opacity: 0.35;
}
.naming {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 72px 0 40px;
  background: var(--background);
}
.field {
  display: flex;
  align-items: center;
  width: 1120px;
  border-bottom: 2px solid var(--amber);
}
.field p {
  flex: 1;
  overflow: hidden;
  font-size: var(--type-title);
  font-weight: 500;
  white-space: nowrap;
}
</style>
