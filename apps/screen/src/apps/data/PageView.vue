<script setup lang="ts">
import type { Component } from 'vue'
import type { Page, WidgetKind } from './pages'
import { titleOf } from './pages'
import AlertsWidget from './widgets/AlertsWidget.vue'
import CircleWidget from './widgets/CircleWidget.vue'
import CurveWidget from './widgets/CurveWidget.vue'
import FaultsWidget from './widgets/FaultsWidget.vue'
import { CELL } from './widgets/frame'
import GaugeWidget from './widgets/GaugeWidget.vue'
import PeaksWidget from './widgets/PeaksWidget.vue'
import RowsWidget from './widgets/RowsWidget.vue'
import SprintWidget from './widgets/SprintWidget.vue'
import ValueWidget from './widgets/ValueWidget.vue'

defineProps<{ page: Page }>()

const views: Record<WidgetKind, Component> = {
  value: ValueWidget,
  gauge: GaugeWidget,
  curve: CurveWidget,
  circle: CircleWidget,
  rows: RowsWidget,
  peaks: PeaksWidget,
  sprint: SprintWidget,
  alerts: AlertsWidget,
  faults: FaultsWidget,
}
</script>

<template>
  <div class="page">
    <section
      v-for="widget in page.widgets"
      :key="widget.id"
      class="widget"
      :class="{ first: widget.x === 0, top: widget.y === 0 }"
      :style="{ left: `${widget.x * CELL.width}px`, top: `${widget.y * CELL.height}px`, width: `${widget.w * CELL.width}px`, height: `${widget.h * CELL.height}px` }"
    >
      <!-- A curve names each of its lines. -->
      <h2 v-if="widget.kind !== 'curve'">{{ titleOf(widget) }}</h2>
      <component :is="views[widget.kind]" :widget />
    </section>
    <p v-if="page.widgets.length === 0" class="empty">Page vide. Touchez le crayon pour la remplir.</p>
  </div>
</template>

<style scoped>
.page {
  position: absolute;
  inset: 0;
}
.widget {
  position: absolute;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 16px 24px;
  border-top: 1px solid var(--line);
  border-left: 1px solid var(--line);
  contain: strict;
}
.first {
  border-left-color: transparent;
}
.top {
  border-top-color: transparent;
}
h2 {
  flex: none;
  overflow: hidden;
  font-size: 22px;
  line-height: 28px;
  font-weight: 400;
  color: var(--text-dim);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.empty {
  padding: 24px;
  color: var(--text-dim);
}

/* Shared by the widgets that are lists. */
.widget :deep(.corner) {
  position: absolute;
  z-index: 1;
  top: 0;
  right: 0;
  color: var(--text-dim);
}
.widget :deep(ul) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  margin: 4px 0 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: none;
}
.widget :deep(.rows) {
  justify-content: space-evenly;
}
.widget :deep(li) {
  display: flex;
  flex: none;
  gap: 16px;
}
.widget :deep(.rows li) {
  align-items: baseline;
  justify-content: space-between;
}
.widget :deep(.name) {
  overflow: hidden;
  font-size: 23px;
  color: var(--text-dim);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.widget :deep(.reading) {
  flex: none;
  max-width: 60%;
  overflow: hidden;
  font-size: 28px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.widget :deep(.reading small) {
  margin-left: 6px;
  font-size: var(--type-caption);
  font-weight: 400;
  color: var(--text-dim);
}
.widget :deep(.lines li) {
  align-items: center;
  min-height: 60px;
  border-bottom: 1px solid var(--line);
  font-size: 27px;
}
.widget :deep(.text) {
  flex: 1;
}
.widget :deep(.code) {
  font-size: 22px;
  color: var(--text-dim);
}
.widget :deep(.none) {
  margin-top: 8px;
  font-size: 30px;
}
</style>
