import { defineAsyncComponent, type Component } from 'vue'
import type { AppName } from '../stage/stage'
import { appCatalogue } from './catalogue'
import MediaApp from './media/MediaApp.vue'

export type App = (typeof appCatalogue)[number] & { view: Component }

const views: Record<AppName, Component> = {
  media: MediaApp,
  data: defineAsyncComponent(() => import('./data/DataApp.vue')),
  settings: defineAsyncComponent(() => import('./settings/SettingsApp.vue')),
}

export const apps: readonly App[] = appCatalogue.map(app => ({ ...app, view: views[app.name] }))
