import { defineAsyncComponent, type Component } from 'vue'
import type { AppName } from '../stage/stage'
import { appCatalogue } from './catalogue'
import MediaApp from './media/MediaApp.vue'

export type App = (typeof appCatalogue)[number] & { view: Component }

const dataApp = () => import('./data/DataApp.vue')
const settingsApp = () => import('./settings/SettingsApp.vue')

const views: Record<AppName, Component> = {
  media: MediaApp,
  data: defineAsyncComponent(dataApp),
  settings: defineAsyncComponent(settingsApp),
}

/** So that opening one for the first time is as quick as the next ones. */
export const fetchApps = () => Promise.all([dataApp(), settingsApp()])

export const apps: readonly App[] = appCatalogue.map(app => ({ ...app, view: views[app.name] }))
