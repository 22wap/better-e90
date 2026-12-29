import { computed, type ComputedRef } from 'vue'
import { appCatalogue } from '../apps/catalogue'
import { usePages } from '../apps/data/pages'
import { mediaViews } from '../apps/media/views'
import { settingsPages } from '../apps/settings/pages'
import type { AppName } from '../stage/stage'

/** One precise place of the screen, as `stage.open(app, view)` takes it. `view` at null: the app, on the page it was left on. */
export type Target = { app: AppName; view: string | null; label: string; /** The app it belongs to, in French. */ group: string }

/** Every place one can be led to. The data pages are the driver's own: the list lives. */
export function useTargets(): ComputedRef<readonly Target[]> {
  const pages = usePages()
  return computed(() => {
    const views: Record<AppName, readonly { view: string; label: string }[]> = {
      media: mediaViews,
      data: pages.value.map(({ id, name }) => ({ view: String(id), label: name })),
      settings: settingsPages,
    }
    return appCatalogue.flatMap(({ name, label: group }) => [
      { app: name, view: null, label: group, group },
      ...views[name].map(({ view, label }) => ({ app: name, view, label, group })),
    ])
  })
}
