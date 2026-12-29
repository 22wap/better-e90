import { addProtocol, Map, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import type { DangerMarks } from '../danger'
import { addDangerLayers } from '../danger/danger-layer'
import type { Point } from '../navigation/types'
import type { Camera } from './camera'
import { drawings } from './drawings'
import { HAND_SLACK } from './map-control'
import { openMap } from './map-data'
import { mapStyle, roadNames, routeColour } from './style'

const WIDTH = 1920
const HEIGHT = 720
const BY_BUTTON_MS = 300

/** none: the map is scenery. few: only the big roads, the guidance says the rest. */
export type Names = 'none' | 'few' | 'all'

export type MapScene = {
  look(camera: Camera): void
  /** The view as it is, told from that place of the screen (px). */
  camera(focusX: number, focusY: number): Camera
  onScreen(point: Point): { x: number; y: number }
  onMap(x: number, y: number): Point
  zoomBy(steps: number): void
  /** Around the middle of the view, that stays where it is. */
  turn(bearing: number, pitch: number): void
  setRoute(points: Point[] | null): void
  /** Share of the route behind the car, 0..1. */
  setDriven(share: number): void
  /** The road through the next manoeuvre, the way it goes. */
  setManeuver(points: Point[] | null): void
  setPins(points: Point[]): void
  setNames(names: Names): void
  setDangers(marks: DangerMarks): void
  showDangers(on: boolean): void
  dispose(): void
}

export type MapSceneListeners = {
  /** A picture was drawn, whoever asked for it. */
  drawn(): void
  /** A hand moves the map. */
  handled(): void
}

function placement({ longitude, latitude, zoom, bearing, pitch, focusX, focusY }: Camera) {
  return {
    center: [longitude, latitude] as Point,
    zoom,
    bearing,
    pitch,
    padding: {
      left: Math.max(0, 2 * focusX - WIDTH),
      right: Math.max(0, WIDTH - 2 * focusX),
      top: Math.max(0, 2 * focusY - HEIGHT),
      bottom: Math.max(0, HEIGHT - 2 * focusY),
    },
  }
}

type Shape = { type: 'LineString'; coordinates: Point[] } | { type: 'Point'; coordinates: Point; direction?: number }

/** Everything that touches MapLibre. The container must be on screen: the canvas takes its size once and for all. */
export async function createMapScene(container: HTMLElement, first: Camera, listeners: MapSceneListeners): Promise<MapScene> {
  const archive = await openMap()
  if (archive) {
    const protocol = new Protocol()
    protocol.add(archive)
    addProtocol('pmtiles', protocol.tile)
  } else console.warn('Carte absente : la récupérer une fois avec « bun run scripts/fetch-map.ts ».')

  setWorkerUrl(workerUrl)
  const map = new Map({
    container,
    style: mapStyle(archive?.source.getKey() ?? null),
    maxPitch: 60,
    minZoom: 6,
    maxZoom: 18.5,
    // Close by, one large tile rather than dozens cut out of it.
    zoomLevelsToOverscale: undefined,
    pixelRatio: 1,
    clickTolerance: HAND_SLACK,
    fadeDuration: 0,
    trackResize: false,
    attributionControl: false,
    renderWorldCopies: false,
    validateStyle: import.meta.env.DEV,
    boxZoom: false,
    dragRotate: false,
    touchPitch: false,
    keyboard: false,
    canvasContextAttributes: { powerPreference: 'high-performance' },
  })
  map.jumpTo(placement(first))
  map.touchZoomRotate.disableRotation()
  map.on('render', listeners.drawn)
  map.on('move', event => {
    if (event.originalEvent) listeners.handled()
  })
  await map.once('style.load')
  for (const { name, image, options } of drawings()) map.addImage(name, image, options)
  const dangers = addDangerLayers(map)

  type View = { zoom: number; bearing: number; pitch: number }
  /** Where the view is going by itself, so that quick presses add up. */
  let goal: View | null = null
  map.on('moveend', () => void (goal = null))

  function ease(change: (view: View) => Partial<View>) {
    const view = goal ?? { zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }
    const next = { ...view, ...change(view) }
    map.easeTo({ ...next, duration: BY_BUTTON_MS })
    goal = next
  }

  function fill(name: 'route' | 'maneuver' | 'pins', shapes: Shape[]) {
    const features = shapes.map(shape => {
      const properties = shape.type === 'Point' ? { direction: shape.direction } : {}
      return { type: 'Feature' as const, geometry: shape, properties }
    })
    void map.getSource<GeoJSONSource>(name)!.setData({ type: 'FeatureCollection', features })
  }

  return {
    look: camera => void map.jumpTo(placement(camera)),
    camera(focusX, focusY) {
      const { lng, lat } = map.unproject([focusX, focusY])
      return { longitude: lng, latitude: lat, zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), focusX, focusY }
    },
    onScreen: point => map.project(point),
    onMap: (x, y) => map.unproject([x, y]).toArray(),
    zoomBy: steps => ease(({ zoom }) => ({ zoom: zoom + steps })),
    turn: (bearing, pitch) => ease(() => ({ bearing, pitch })),
    setRoute: points => fill('route', points ? [{ type: 'LineString', coordinates: points }] : []),
    setDriven: share => void map.setPaintProperty('route', 'line-gradient', routeColour(share)),
    setManeuver(points) {
      if (!points) return fill('maneuver', [])
      const [[x1, y1], [x2, y2]] = [points.at(-2)!, points.at(-1)!]
      const direction = (Math.atan2((x2 - x1) * Math.cos((y2 * Math.PI) / 180), y2 - y1) * 180) / Math.PI
      fill('maneuver', [
        { type: 'LineString', coordinates: points },
        { type: 'Point', coordinates: [x2, y2], direction },
      ])
    },
    setPins: points => fill('pins', points.map(coordinates => ({ type: 'Point', coordinates }))),
    setNames(names) {
      if (!archive) return
      const visibility = names === 'none' ? 'none' : 'visible'
      for (const layer of ['road-names', 'road-numbers', 'towns']) map.setLayoutProperty(layer, 'visibility', visibility)
      if (names !== 'none') map.setFilter('road-names', roadNames[names])
    },
    setDangers: dangers.set,
    showDangers: dangers.show,
    dispose: () => map.remove(),
  }
}
