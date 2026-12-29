import { inject, readonly, ref, shallowRef, type InjectionKey, type Ref } from 'vue'
import type { Point } from '../navigation/types'

/**
 * - follow: the map keeps the car at the focus point of the stage
 * - free: moved by hand, stays where it was left
 * - overview: the whole route
 */
export type MapView = 'follow' | 'free' | 'overview'

export type MapControl = {
  view: Readonly<Ref<MapView>>
  follow(): void
  overview(): void
  /** Called by the map itself when a finger drags it. */
  release(): void
  /** Zoom steps asked by hand, added to the automatic zoom. */
  zoom: Readonly<Ref<number>>
  zoomBy(steps: number): void
  /** The place a finger was held on in the map app, marked on the map until set back to null. */
  picked: Readonly<Ref<Point | null>>
  pick(point: Point | null): void
}

/** What the map's surroundings may ask it, without knowing how it is drawn. */
export function createMapControl(): MapControl {
  const view = ref<MapView>('follow')
  const zoom = ref(0)
  const picked = shallowRef<Point | null>(null)
  return {
    view: readonly(view),
    zoom: readonly(zoom),
    picked,
    follow() {
      view.value = 'follow'
      zoom.value = 0
    },
    overview: () => void (view.value = 'overview'),
    release: () => void (view.value = 'free'),
    zoomBy: steps => void (zoom.value += steps),
    pick: point => void (picked.value = point),
  }
}

export const mapControlKey: InjectionKey<MapControl> = Symbol('map control')

export function useMapControl(): MapControl {
  const control = inject(mapControlKey)
  if (!control) throw new Error('No map control provided')
  return control
}
