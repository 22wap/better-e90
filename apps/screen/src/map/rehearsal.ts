import type { AddLayerObject, Map } from 'maplibre-gl'

const SOURCE = 'rehearsal'
/** Degrees: small enough to be all in the first view, long enough to write a letter along it. */
const REACH = 0.002
/** All that the layers ask of what they draw. */
const properties = { name: 'A', ref: 'A', kind_detail: 'primary', population_rank: 9, height: 9, direction: 0, glyph: 'speed', limit: '5' }

/**
 * Draws once every kind of thing the map may have to draw, so that the graphics card learns them all behind the logo.
 * It would otherwise learn them one by one on the road, each time stopping the picture. Returns what takes them away.
 */
export function rehearse(map: Map) {
  const { lng, lat } = map.getCenter()
  const [west, east, south, north] = [lng - REACH, lng + REACH, lat - REACH, lat + REACH]
  const shapes = [
    { type: 'Polygon' as const, coordinates: [[[west, south], [east, south], [east, north], [west, south]]] },
    { type: 'LineString' as const, coordinates: [[west, south], [east, north]] },
    { type: 'Point' as const, coordinates: [lng, lat] },
  ]
  const features = shapes.map(geometry => ({ type: 'Feature' as const, geometry, properties }))
  map.addSource(SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features }, lineMetrics: true })

  const layers = map.getStyle().layers.map(layer => {
    const { 'source-layer': _, filter, minzoom, maxzoom, ...copy } = layer as typeof layer & Record<'source-layer' | 'filter' | 'minzoom' | 'maxzoom', unknown>
    const overlap = layer.type === 'symbol' && { 'text-allow-overlap': true, 'icon-allow-overlap': true }
    return { ...copy, id: `${SOURCE}-${layer.id}`, source: SOURCE, layout: { ...layer.layout, ...overlap, visibility: 'visible' } } as AddLayerObject
  })
  for (const layer of layers) map.addLayer(layer)

  return () => {
    for (const { id } of layers) map.removeLayer(id)
    map.removeSource(SOURCE)
  }
}
