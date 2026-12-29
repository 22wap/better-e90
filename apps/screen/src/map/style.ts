import type { ExpressionSpecification, FilterSpecification, StyleSpecification } from 'maplibre-gl'
import medium from '../ui/fonts/barlow-semi-condensed-500.woff2?url'

/** Black on black: neutral greys that get lighter with the importance of the road. The only colour is the route's. */
const ink = {
  ground: '#0c0d0e',
  wood: '#101112',
  water: '#1c1d20',
  building: '#090a0b',
  minor: '#383a3d',
  tertiary: '#44464a',
  secondary: '#54575b',
  primary: '#6a6d71',
  motorway: '#95989c',
  edge: '#3b3d40',
  name: '#a3a19c',
  town: '#b9b6b0',
  light: '#f2efe9',
  route: '#ff7e00',
  driven: '#54341a',
}

const FONT = ['Barlow']
const nothing = { type: 'FeatureCollection', features: [] } as const

type RoadClass = 'motorway' | 'primary' | 'secondary' | 'tertiary' | 'minor' | 'service'

const byClass = <T extends string | number>(values: Record<RoadClass, T>): ExpressionSpecification => [
  'match',
  ['get', 'kind_detail'],
  ['motorway', 'trunk'],
  values.motorway,
  'primary',
  values.primary,
  ['secondary', 'primary_link', 'motorway_link', 'trunk_link'],
  values.secondary,
  ['tertiary', 'secondary_link', 'tertiary_link'],
  values.tertiary,
  'service',
  values.service,
  values.minor,
]

/** Width of each class of road (px) by zoom. The gaps between classes are wide on purpose: they must show at a glance. */
const widths: [number, Record<RoadClass, number>][] = [
  [7, { motorway: 1, primary: 0.4, secondary: 0, tertiary: 0, minor: 0, service: 0 }],
  [10, { motorway: 2.2, primary: 1, secondary: 0.6, tertiary: 0.3, minor: 0, service: 0 }],
  [12, { motorway: 4.4, primary: 2.4, secondary: 1.6, tertiary: 1.1, minor: 0.6, service: 0 }],
  [14, { motorway: 9, primary: 5, secondary: 3.6, tertiary: 2.6, minor: 1.6, service: 0.5 }],
  [16, { motorway: 14, primary: 10, secondary: 7, tertiary: 6, minor: 4.5, service: 2 }],
  [18, { motorway: 34, primary: 26, secondary: 20, tertiary: 18, minor: 15, service: 6 }],
]

const byZoom = (stops: [number, number | ExpressionSpecification][], base = 1.5): ExpressionSpecification => [
  'interpolate',
  ['exponential', base],
  ['zoom'],
  ...stops.flat(),
] as ExpressionSpecification

/** `extra` widens the road on both sides. */
const roadWidth = (extra = 0) =>
  byZoom(widths.map(([zoom, values]) => [zoom, extra ? ['+', byClass(values), extra] : byClass(values)]))

const isRoad: ExpressionSpecification = [
  'any',
  ['match', ['get', 'kind'], ['highway', 'major_road', 'minor_road'], true, false],
  ['==', ['get', 'kind_detail'], 'living_street'],
]
const inTunnel: ExpressionSpecification = ['==', ['get', 'is_tunnel'], true]
const isMotorway: ExpressionSpecification = ['match', ['get', 'kind_detail'], ['motorway', 'trunk'], true, false]
/** Seen from far away, only what crosses a region matters. */
const shownFrom: ExpressionSpecification = [
  '>=',
  ['zoom'],
  byClass({ motorway: 0, primary: 9, secondary: 10, tertiary: 11.5, minor: 13, service: 15.5 }),
]
const importance = byClass({ motorway: 5, primary: 4, secondary: 3, tertiary: 2, minor: 1, service: 0 })
const roadColour = byClass({
  motorway: ink.motorway,
  primary: ink.primary,
  secondary: ink.secondary,
  tertiary: ink.tertiary,
  minor: ink.minor,
  service: ink.minor,
})

const french: ExpressionSpecification = ['coalesce', ['get', 'name:fr'], ['get', 'name']]

/** Road names: only the big ones while guiding, where the panel already says which street to take. */
export const roadNames = {
  few: ['match', ['get', 'kind_detail'], ['primary', 'secondary'], true, false],
  all: [
    'all',
    ['match', ['get', 'kind_detail'], ['service', 'motorway', 'trunk', 'motorway_link', 'trunk_link', 'primary_link'], false, isRoad],
    ['!', inTunnel],
  ],
} satisfies Record<string, FilterSpecification>

/** The ground is left bare: it is the colour of the page below. Without archive only the route is drawn. */
export function mapStyle(archive: string | null): StyleSpecification {
  const base: StyleSpecification['layers'] = [
    {
      id: 'woods',
      type: 'fill',
      source: 'map',
      'source-layer': 'landuse',
      filter: ['match', ['get', 'kind'], ['park', 'forest', 'wood', 'cemetery', 'garden', 'nature_reserve', 'golf_course'], true, false],
      paint: { 'fill-color': ink.wood, 'fill-antialias': false },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'map',
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': ink.water },
    },
    {
      id: 'streams',
      type: 'line',
      source: 'map',
      'source-layer': 'water',
      minzoom: 11,
      filter: ['all', ['==', ['geometry-type'], 'LineString'], ['match', ['get', 'kind'], ['river', 'canal'], true, false]],
      paint: { 'line-color': ink.water, 'line-width': byZoom([[11, 1], [16, 6]]) },
    },
    {
      id: 'buildings',
      type: 'fill-extrusion',
      source: 'map',
      'source-layer': 'buildings',
      minzoom: 15.6,
      filter: ['==', ['get', 'kind'], 'building'],
      paint: {
        'fill-extrusion-color': ink.building,
        // Lower than life, and under the roads: the relief of the town, never at the price of a street.
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15.6, 0, 16.4, ['*', 0.3, ['coalesce', ['get', 'height'], 9]]],
      },
    },
    {
      id: 'tunnels',
      type: 'line',
      source: 'map',
      'source-layer': 'roads',
      minzoom: 13,
      filter: ['all', isRoad, inTunnel, shownFrom],
      layout: { 'line-join': 'round', 'line-sort-key': importance },
      paint: { 'line-color': roadColour, 'line-width': roadWidth(), 'line-opacity': 0.5 },
    },
    {
      id: 'road-gaps',
      type: 'line',
      source: 'map',
      'source-layer': 'roads',
      minzoom: 14.8,
      filter: ['all', isRoad, ['!', inTunnel], shownFrom],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': ink.ground, 'line-width': roadWidth(3) },
    },
    {
      // The two fine lines along a motorway, as BMW draws them.
      id: 'motorway-edges',
      type: 'line',
      source: 'map',
      'source-layer': 'roads',
      minzoom: 13,
      filter: ['all', isMotorway, ['!', inTunnel]],
      paint: { 'line-color': ink.edge, 'line-width': 1.5, 'line-gap-width': byZoom([[13, 9], [14, 13], [16, 20], [18, 44]]) },
    },
    {
      id: 'roads',
      type: 'line',
      source: 'map',
      'source-layer': 'roads',
      filter: ['all', isRoad, ['!', inTunnel], shownFrom],
      layout: { 'line-join': 'round', 'line-sort-key': importance },
      paint: { 'line-color': roadColour, 'line-width': roadWidth() },
    },
  ]

  const names: StyleSpecification['layers'] = [
    {
      id: 'road-names',
      type: 'symbol',
      source: 'map',
      'source-layer': 'roads',
      minzoom: 14.5,
      filter: roadNames.all,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 700,
        'symbol-sort-key': ['-', importance],
        'text-field': french,
        'text-font': FONT,
        'text-size': 22,
        'text-padding': 24,
        'text-pitch-alignment': 'viewport',
      },
      paint: { 'text-color': ink.name, 'text-halo-color': ink.ground, 'text-halo-width': 3.5 },
    },
    {
      id: 'towns',
      type: 'symbol',
      source: 'map',
      'source-layer': 'places',
      maxzoom: 15.5,
      filter: [
        'all',
        ['==', ['get', 'kind'], 'locality'],
        ['>=', ['get', 'population_rank'], ['step', ['zoom'], 11, 8.5, 9, 9.8, 8, 11, 7, 12, 6, 13, 4]],
      ],
      layout: {
        'symbol-sort-key': ['-', ['get', 'population_rank']],
        'text-field': french,
        'text-font': FONT,
        'text-size': ['interpolate', ['linear'], ['get', 'population_rank'], 6, 21, 9, 24, 12, 32],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.06,
        'text-max-width': 9,
        'text-padding': 30,
      },
      paint: {
        'text-color': ['case', ['>=', ['get', 'population_rank'], 9], ink.town, ink.name],
        'text-halo-color': ink.ground,
        'text-halo-width': 3,
      },
    },
    {
      // Never seen: it takes the room along the route, so that no name is written across it.
      id: 'route-room',
      type: 'symbol',
      source: 'route',
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 40,
        'icon-image': 'head',
        'icon-size': 0.7,
        'icon-allow-overlap': true,
      },
      paint: { 'icon-opacity': 0 },
    },
    {
      id: 'road-numbers',
      type: 'symbol',
      source: 'map',
      'source-layer': 'roads',
      minzoom: 8,
      filter: ['all', isMotorway, ['has', 'ref'], ['<=', ['length', ['get', 'ref']], 6]],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 600,
        'text-field': ['get', 'ref'],
        'text-font': FONT,
        'text-size': 20,
        'text-padding': 60,
        'text-rotation-alignment': 'viewport',
        'text-pitch-alignment': 'viewport',
        'icon-image': 'plate',
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [2, 8, 3, 8],
        'icon-rotation-alignment': 'viewport',
        'icon-pitch-alignment': 'viewport',
      },
      paint: { 'text-color': ink.light },
    },
  ]

  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    light: { intensity: 0.2 },
    'font-faces': { [FONT[0]!]: new URL(medium, location.href).href },
    sources: {
      ...(archive && {
        map: { type: 'vector', tiles: [`pmtiles://${archive}/{z}/{x}/{y}`], maxzoom: 14 },
      }),
      // Low levels on purpose: one tile seen from close by costs less than fifty.
      route: { type: 'geojson', data: nothing, lineMetrics: true, tolerance: 0.2, maxzoom: 13 },
      maneuver: { type: 'geojson', data: nothing, maxzoom: 13 },
      pins: { type: 'geojson', data: nothing, maxzoom: 10 },
    },
    layers: [
      ...(archive ? base : []),
      {
        id: 'route-gap',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ink.ground, 'line-width': byZoom([[9, 8], [13, 12], [16, 22], [18, 42]]) },
      },
      {
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': byZoom([[9, 4], [13, 6], [16, 13], [18, 28]]), 'line-gradient': routeColour(0, false) },
      },
      {
        id: 'maneuver',
        type: 'line',
        source: 'maneuver',
        minzoom: 14.8,
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ink.light, 'line-width': byZoom([[15, 4], [16, 7], [18, 16]]) },
      },
      {
        id: 'maneuver-head',
        type: 'symbol',
        source: 'maneuver',
        minzoom: 14.8,
        filter: ['==', ['geometry-type'], 'Point'],
        layout: {
          'icon-image': 'head',
          'icon-size': byZoom([[15, 0.7], [16, 1.1], [18, 2]]),
          'icon-rotate': ['get', 'direction'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      },
      ...(archive ? names : []),
      {
        id: 'pins',
        type: 'symbol',
        source: 'pins',
        layout: { 'icon-image': 'pin', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      },
    ],
  }
}

/**
 * Amber ahead of the car, faded behind it. `sharp`: to the pixel, but painted one by one, by the thousand and at each step of the car.
 * Otherwise a few pixels off, under the marker: enough unless a hand zooms in on it.
 */
export function routeColour(driven: number, sharp: boolean): ExpressionSpecification {
  if (driven <= 0) return ['interpolate', ['linear'], ['line-progress'], 0, ink.route, 1, ink.route]
  if (sharp || driven >= 1) return ['step', ['line-progress'], ink.driven, driven, ink.route]
  return ['interpolate', ['linear'], ['line-progress'], driven, ink.driven, driven + 1e-9, ink.route]
}

export const plate = { fill: '#17181a', border: '#5d6064' }
export const markers = { light: ink.light, dark: ink.ground }
