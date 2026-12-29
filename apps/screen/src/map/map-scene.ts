import { addProtocol, Map, setWorkerCount, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import type { DangerMarks } from '../danger'
import { addDangerLayers } from '../danger/danger-layer'
import type { Point } from '../navigation/types'
import type { Camera } from './camera'
import { drawings } from './drawings'
import { HAND_SLACK } from './map-control'
import { openMap } from './map-data'
import { rehearse } from './rehearsal'
import { mapStyle, roadNames, routeColour } from './style'

const WIDTH = 1920
const HEIGHT = 720
const BY_BUTTON_MS = 300
/** Tiles are cut on the slow cores of the processor: two at a time, the screen keeps the others. */
const WORKERS = 2
/** Tiles kept out of view, for a change of zoom or a U-turn. Each one weighs megabytes. */
const KEPT_TILES = 12
/** Names are given their place again after that long. As long as they fade: too short to be seen. */
const NAMES_MS = 120

/** few: only the big roads, the guidance says the rest. */
export type Names = 'few' | 'all'

export type MapScene = {
  /** Draws the map from there, at once. */
  look(camera: Camera): void
  /** Held, the map is only drawn when told to `look`. Otherwise also by itself: a tile that lands, a hand that moves it. */
  hold(on: boolean): void
  /** The view as it is, told from that place of the screen (px). */
  camera(focusX: number, focusY: number): Camera
  angles(): Pick<Camera, 'bearing' | 'pitch'>
  onScreen(point: Point): { x: number; y: number }
  onMap(x: number, y: number): Point
  zoomBy(steps: number): void
  /** Around the middle of the view, that stays where it is. */
  turn(bearing: number, pitch: number): void
  setRoute(points: Point[] | null): void
  /** Share of the route behind the car, 0..1. `sharp`: seen from close enough for a few pixels to show. */
  setDriven(share: number, sharp: boolean): void
  /** The road through the next manoeuvre, the way it goes. */
  setManeuver(points: Point[] | null): void
  setPins(points: Point[]): void
  setNames(names: Names): void
  setDangers(marks: DangerMarks): void
  /** With what is written and what warns, or bare: a map that is only scenery. */
  dress(on: boolean): void
  dispose(): void
}

export type MapSceneListeners = {
  /** The first complete picture is there, or there will be none. */
  ready(): void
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
export async function createMapScene(container: HTMLElement, first: () => Camera, listeners: MapSceneListeners): Promise<MapScene> {
  const archive = await openMap()
  if (archive) {
    const protocol = new Protocol()
    protocol.add(archive)
    addProtocol('pmtiles', protocol.tile)
  } else console.warn('Carte absente : la récupérer une fois avec « bun run scripts/fetch-map.ts ».')

  setWorkerUrl(workerUrl)
  setWorkerCount(WORKERS)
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
    fadeDuration: NAMES_MS,
    maxTileCacheSize: KEPT_TILES,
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
  map.jumpTo(placement(first()))
  map.touchZoomRotate.disableRotation()
  map.on('render', listeners.drawn)
  map.on('move', event => {
    if (event.originalEvent) listeners.handled()
  })
  await map.once('style.load')
  for (const { name, image, options } of drawings()) map.addImage(name, image, options)
  const dangers = addDangerLayers(map)
  const endRehearsal = rehearse(map)
  container.style.opacity = '0'
  void map
    .once('load')
    .then(() => {
      endRehearsal()
      return map.once('render')
    })
    .then(() => {
      container.style.opacity = ''
      listeners.ready()
    })

  let held = false
  /** Held, the map wished for another picture since the last one. */
  let wished = false
  const repaint = map.triggerRepaint
  map.triggerRepaint = () => {
    if (held) wished = true
    else repaint.call(map)
  }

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
    look(camera) {
      map.jumpTo(placement(camera))
      wished = false
      map.redraw()
    },
    hold(on) {
      if (on === held) return
      held = on
      if (wished) map.triggerRepaint()
      wished = false
    },
    camera(focusX, focusY) {
      const { lng, lat } = map.unproject([focusX, focusY])
      return { longitude: lng, latitude: lat, zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), focusX, focusY }
    },
    angles: () => ({ bearing: map.getBearing(), pitch: map.getPitch() }),
    onScreen: point => map.project(point),
    onMap: (x, y) => map.unproject([x, y]).toArray(),
    zoomBy: steps => ease(({ zoom }) => ({ zoom: zoom + steps })),
    turn: (bearing, pitch) => ease(() => ({ bearing, pitch })),
    setRoute: points => fill('route', points ? [{ type: 'LineString', coordinates: points }] : []),
    setDriven: (share, sharp) => void map.setPaintProperty('route', 'line-gradient', routeColour(share, sharp)),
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
      if (archive) map.setFilter('road-names', roadNames[names])
    },
    setDangers: dangers.set,
    dress(on) {
      dangers.show(on)
      if (!archive) return
      // Not their visibility: every tile would be cut again, just when the car sets off.
      for (const layer of ['road-names', 'road-numbers', 'towns']) map.setPaintProperty(layer, 'text-opacity', on ? 1 : 0)
      map.setPaintProperty('road-numbers', 'icon-opacity', on ? 1 : 0)
    },
    dispose: () => map.remove(),
  }
}
