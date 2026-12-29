<script setup lang="ts">
import { Pencil } from 'lucide-vue-next'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useStage } from '../../stage/stage'
import BaseButton from '../../ui/BaseButton.vue'
import { usePages, type Page } from './pages'
import PageView from './PageView.vue'

const PageEditor = defineAsyncComponent(() => import('./edit/PageEditor.vue'))

/** Pixels before a finger is said to slide, and before a slide turns the page. */
const SLACK = 24
const TURN = 140

const pages = usePages()
const stage = useStage()
/** A page removed since a button was set to it: the first one. */
const page = computed(() => pages.value.find(({ id }) => String(id) === stage.views.data) ?? pages.value[0]!)
const editing = ref(false)
const direction = ref<'next' | 'previous'>('next')

const open = ({ id }: Page) => stage.open('data', String(id))

// Whoever asked for the page: a finger here, or a button of the car while the pages are being changed.
watch(page, (now, before) => {
  direction.value = pages.value.indexOf(now) > pages.value.indexOf(before) ? 'next' : 'previous'
  if (now.id !== before.id) editing.value = false
})

let from: { x: number; y: number } | null = null
let slid = false
const offset = ref(0)

function press(event: PointerEvent) {
  from = { x: event.clientX, y: event.clientY }
  slid = false
}
function slide(event: PointerEvent) {
  if (!from || !event.buttons) return
  const distance = event.clientX - from.x
  if (!slid && Math.abs(distance) < Math.max(SLACK, Math.abs(event.clientY - from.y))) return
  slid = true
  // Harder to pull where there is no page.
  offset.value = distance * (neighbour(distance) ? 0.5 : 0.15)
}
const neighbour = (distance: number) => pages.value[pages.value.indexOf(page.value) + (distance < 0 ? 1 : -1)]
function release(event: PointerEvent) {
  const distance = from && slid ? event.clientX - from.x : 0
  from = null
  offset.value = 0
  const target = Math.abs(distance) >= TURN ? neighbour(distance) : undefined
  if (target) open(target)
}
function cancel() {
  from = null
  offset.value = 0
}
/** A slide that ends on something to touch must not press it. */
function ignoreAfterSlide(event: MouseEvent) {
  if (slid) event.stopPropagation()
}

function close() {
  editing.value = false
}
</script>

<template>
  <section class="data">
    <PageEditor v-if="editing" :page="page.id" @close="close" />
    <template v-else>
      <nav>
        <div class="names">
          <button v-for="item in pages" :key="item.id" type="button" class="name" :class="{ current: item.id === page.id }" @click="open(item)">{{ item.name }}</button>
        </div>
        <BaseButton :icon="Pencil" label="Modifier les pages" icon-only quiet @click="editing = true" />
      </nav>
      <div
        class="pages"
        :style="{ transform: offset ? `translateX(${offset}px)` : undefined }"
        @pointerdown="press"
        @pointermove="slide"
        @pointerup="release"
        @pointercancel="cancel"
        @click.capture="ignoreAfterSlide"
      >
        <Transition :name="direction">
          <PageView :key="page.id" :page />
        </Transition>
      </div>
    </template>
  </section>
</template>

<style scoped>
.data {
  overflow: hidden;
}
nav {
  display: flex;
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
  position: relative;
  flex: none;
  padding: 0 24px;
  color: var(--text-dim);
  font-size: 26px;
  font-weight: 500;
}
.current {
  color: var(--text);
}
.current::after {
  content: '';
  position: absolute;
  inset: auto 24px 0;
  height: 3px;
  background: var(--amber);
}
.pages {
  position: absolute;
  inset: 72px 0 0;
  touch-action: pan-y;
}
.next-enter-active,
.next-leave-active,
.previous-enter-active,
.previous-leave-active {
  transition: transform 0.28s var(--ease-out);
}
.next-enter-from,
.previous-leave-to {
  transform: translateX(100%);
}
.next-leave-to,
.previous-enter-from {
  transform: translateX(-100%);
}
</style>
