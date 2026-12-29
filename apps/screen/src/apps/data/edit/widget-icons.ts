import { ChartSpline, Crosshair, Gauge, Hash, List, Timer, TrendingUp, TriangleAlert, Wrench } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { WidgetKind } from '../pages'

export const widgetIcons: Record<WidgetKind, Component> = {
  value: Hash,
  gauge: Gauge,
  curve: ChartSpline,
  rows: List,
  peaks: TrendingUp,
  circle: Crosshair,
  sprint: Timer,
  alerts: TriangleAlert,
  faults: Wrench,
}
