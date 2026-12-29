import type { ExpressionSpecification, GeoJSONSource, Map } from 'maplibre-gl'
import type { DangerKind } from './data'
import type { DangerMarks } from '.'

/** On the bare map, the road itself darkens to red. On the route, two lines run along it: the amber stays whole. */
const colours = { soft: '#8a302b', route: '#ff3b30', plate: '#0c0d0e', sign: '#f2efe9' }

/** Drawn twice as large as shown, for clean edges. */
const DETAIL = 2
const SIZE = 48
const MIDDLE = SIZE / 2

type Glyph = 'speed' | 'average' | 'camera' | 'redLight' | 'crossing' | 'lane'

/** A round sign with a red edge. Inside, the limit, or what else is being watched. */
const glyphs: Record<Glyph, (context: CanvasRenderingContext2D) => void> = {
  speed() {},
  /** From one post to the other. */
  average(context) {
    for (const x of [2, SIZE - 2]) {
      context.moveTo(x, 13)
      context.lineTo(x, SIZE - 13)
    }
  },
  camera(context) {
    context.roundRect(14, 18, 20, 14, 2.5)
    context.moveTo(28, 25)
    context.arc(MIDDLE, 25, 3.5, 0, Math.PI * 2)
    context.moveTo(20, 14.5)
    context.lineTo(28, 14.5)
  },
  redLight(context) {
    for (const y of [15.5, 24, 32.5]) {
      context.moveTo(MIDDLE + 1, y)
      context.arc(MIDDLE, y, 1, 0, Math.PI * 2)
    }
  },
  crossing(context) {
    context.moveTo(16, 18)
    context.lineTo(32, 30)
    context.moveTo(32, 18)
    context.lineTo(16, 30)
  },
  lane(context) {
    context.moveTo(MIDDLE, 14)
    context.lineTo(31, MIDDLE)
    context.lineTo(MIDDLE, 34)
    context.lineTo(17, MIDDLE)
    context.closePath()
  },
}

function draw(glyph: Glyph) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE * DETAIL
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.scale(DETAIL, DETAIL)
  context.beginPath()
  context.arc(MIDDLE, MIDDLE, 18, 0, Math.PI * 2)
  context.lineWidth = 7
  context.strokeStyle = context.fillStyle = colours.plate
  context.stroke()
  context.fill()
  context.lineWidth = 3.5
  context.strokeStyle = colours.route
  context.stroke()
  context.beginPath()
  glyphs[glyph](context)
  context.lineCap = context.lineJoin = 'round'
  context.lineWidth = 3
  context.strokeStyle = colours.sign
  context.stroke()
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

const glyphOf: Record<DangerKind, Glyph> = {
  fixed: 'speed', mobile: 'speed', average: 'average', redLight: 'redLight', crossing: 'crossing', lane: 'lane',
}

const byZoom = (...stops: [zoom: number, value: number][]) =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()] as unknown as ExpressionSpecification

/** Adds what is drawn of the dangers to the map, under its names and its pins. */
export function addDangerLayers(map: Map) {
  const nothing = { type: 'FeatureCollection' as const, features: [] }
  for (const glyph of Object.keys(glyphs) as Glyph[]) map.addImage(`danger-${glyph}`, draw(glyph), { pixelRatio: DETAIL })
  map.addSource('danger-zones', { type: 'geojson', data: nothing, tolerance: 0.2, maxzoom: 13 })
  map.addSource('danger-cameras', { type: 'geojson', data: nothing, maxzoom: 13 })
  map.addLayer(
    {
      id: 'danger-soft',
      type: 'line',
      source: 'danger-zones',
      minzoom: 10,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colours.soft, 'line-width': byZoom([10, 1.5], [13, 3], [16, 7], [18, 18]) },
    },
    'route-gap',
  )
  map.addLayer(
    {
      id: 'danger-route',
      type: 'line',
      source: 'danger-zones',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': colours.route,
        'line-width': byZoom([9, 1.5], [13, 3], [16, 5], [18, 8]),
        'line-gap-width': byZoom([9, 6], [13, 9], [16, 19], [18, 38]),
      },
    },
    'maneuver',
  )
  map.addLayer(
    {
      id: 'danger-cameras',
      type: 'symbol',
      source: 'danger-cameras',
      minzoom: 10,
      layout: {
        'icon-image': ['concat', 'danger-', ['get', 'glyph']],
        'icon-size': byZoom([10, 0.4], [13, 0.85], [15.5, 1.2]),
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'text-field': ['step', ['zoom'], '', 12.5, ['get', 'limit']],
        'text-font': ['Barlow'],
        'text-size': byZoom([13, 16], [15.5, 23]),
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: { 'text-color': colours.sign },
    },
    'pins',
  )

  let marks: DangerMarks = { zones: [], cameras: [], onRoute: false }
  let shown = true

  /** An empty layer still costs at each picture: only those with something to say are there. */
  function choose() {
    const wanted = {
      'danger-soft': marks.zones.length > 0 && !marks.onRoute,
      'danger-route': marks.zones.length > 0 && marks.onRoute,
      'danger-cameras': marks.cameras.length > 0,
    }
    for (const [layer, on] of Object.entries(wanted)) map.setLayoutProperty(layer, 'visibility', shown && on ? 'visible' : 'none')
  }
  choose()

  return {
    set(next: DangerMarks) {
      marks = next
      choose()
      const { zones, cameras } = marks
      void map.getSource<GeoJSONSource>('danger-zones')!.setData({
        type: 'FeatureCollection',
        features: zones.map(coordinates => ({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: {} })),
      })
      void map.getSource<GeoJSONSource>('danger-cameras')!.setData({
        type: 'FeatureCollection',
        features: cameras.map(({ point, kind, limit }) => {
          const glyph = glyphOf[kind] === 'speed' && limit === null ? 'camera' : glyphOf[kind]
          return { type: 'Feature', geometry: { type: 'Point', coordinates: point }, properties: { glyph, limit: limit === null ? '' : String(limit) } }
        }),
      })
    },
    show(on: boolean) {
      shown = on
      choose()
    },
  }
}
