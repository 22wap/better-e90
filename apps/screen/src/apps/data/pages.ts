import { ref, watch, type Ref } from 'vue'
import { isReadingKey, readingDomains, readings, type Reading, type ReadingKey } from '../../car'
import type { Area, Size } from './grid'
import type { WindowSeconds } from './scale'
import { shippedPages } from './shipped'

export type WidgetKind = 'value' | 'gauge' | 'curve' | 'circle' | 'rows' | 'peaks' | 'sprint' | 'alerts' | 'faults'

export type Widget = Area & {
  id: number
  kind: WidgetKind
  /** What it shows, in order. A gauge takes the value aimed at as its second one. */
  keys: ReadingKey[]
  title?: string
  /** Of a gauge. */
  shape?: 'arc' | 'bar'
  /** Of a curve. */
  seconds?: WindowSeconds
}

export type Page = { id: number; name: string; widgets: Widget[] }

type WidgetRules = {
  label: string
  least: Size
  usual: Size
  /** How many values the driver may choose, none when the widget knows its own. */
  choice?: { min: number; max: number; numbersOnly: boolean }
  /** Values it needs even while the page is closed. */
  records?(widget: Widget): readonly ReadingKey[]
}

export const SPRINT_KEY: ReadingKey = 'drive.speed'
export const circleKeys = ['drive.accelerationLong', 'drive.accelerationLat'] as const satisfies readonly ReadingKey[]
const chosen = ({ keys }: Widget) => keys

export const widgetRules: Record<WidgetKind, WidgetRules> = {
  value: { label: 'Valeur', least: { w: 2, h: 1 }, usual: { w: 3, h: 2 }, choice: { min: 1, max: 1, numbersOnly: false } },
  gauge: { label: 'Jauge', least: { w: 2, h: 1 }, usual: { w: 3, h: 3 }, choice: { min: 1, max: 2, numbersOnly: true } },
  curve: { label: 'Courbe', least: { w: 4, h: 2 }, usual: { w: 8, h: 4 }, choice: { min: 1, max: 4, numbersOnly: true }, records: chosen },
  rows: { label: 'Liste', least: { w: 3, h: 2 }, usual: { w: 4, h: 3 }, choice: { min: 1, max: 12, numbersOnly: false } },
  peaks: { label: 'Records', least: { w: 2, h: 2 }, usual: { w: 4, h: 3 }, choice: { min: 1, max: 6, numbersOnly: true }, records: chosen },
  circle: { label: 'Accélérations', least: { w: 3, h: 3 }, usual: { w: 4, h: 4 }, records: () => circleKeys },
  sprint: { label: 'Chrono 0\u00a0à\u00a0100', least: { w: 2, h: 2 }, usual: { w: 3, h: 2 }, records: () => [SPRINT_KEY] },
  alerts: { label: 'Alertes', least: { w: 3, h: 2 }, usual: { w: 4, h: 4 } },
  faults: { label: 'Codes défaut', least: { w: 3, h: 2 }, usual: { w: 4, h: 3 } },
}

export const isChoosable = ({ kind }: Reading, numbersOnly: boolean) => !numbersOnly || kind === 'number'

export function titleOf({ title, kind, keys }: Widget) {
  if (title) return title
  if (kind === 'value' || kind === 'gauge') return readings[keys[0]!].label
  if (kind === 'curve') return keys.map(key => readings[key].label).join(', ')
  if (kind !== 'rows') return widgetRules[kind].label
  const [domain, ...others] = new Set(keys.map(key => readings[key].domain))
  return others.length ? 'Mesures' : readingDomains[domain!]
}

export const recordedKeys = (pages: readonly Page[]) =>
  new Set(pages.flatMap(({ widgets }) => widgets.flatMap(widget => widgetRules[widget.kind].records?.(widget) ?? [])))

const STORAGE_KEY = 'e90.data-pages'
/** Bump when a stored page can no longer be read as it is. */
const VERSION = 1

type Stored = { version: number; pages: Page[] }

export const storePages = (pages: readonly Page[]) => JSON.stringify({ version: VERSION, pages })

/** Pages of another version are dropped for the shipped ones. A widget lives on without the values this screen does not know, if enough are left. */
export function readPages(text: string | null): Page[] {
  const stored = text === null ? null : (JSON.parse(text) as Stored)
  if (stored?.version !== VERSION) return shippedPages()
  return stored.pages.map(page => ({
    ...page,
    widgets: page.widgets
      .filter(({ kind }) => Object.hasOwn(widgetRules, kind))
      .map(widget => ({ ...widget, keys: widget.keys.filter(isReadingKey) }))
      .filter(({ kind, keys }) => keys.length >= (widgetRules[kind].choice?.min ?? 0)),
  }))
}

let pages: Ref<Page[]> | undefined

/** The driver's own pages, saved as they change. */
export function usePages(): Ref<Page[]> {
  if (!pages) {
    pages = ref(readPages(localStorage.getItem(STORAGE_KEY)))
    watch(pages, next => localStorage.setItem(STORAGE_KEY, storePages(next)), { deep: true })
  }
  return pages
}

/** The page the driver left, until the screen restarts. */
export const lastPage = ref<number | null>(null)
