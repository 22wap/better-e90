import { Color, Float32BufferAttribute, LatheGeometry, MeshStandardMaterial, Vector2, type BufferGeometry } from 'three'

/** Average colour of the spokes at each distance from the hub: [share of the radius, share of the depth, colour]. */
const rings: [number, number, string][] = [
  [1, 0.9, '#8b8f94'],
  [0.93, 0.955, '#55585c'],
  [0.8, 0.99, '#47494d'],
  [0.55, 1.01, '#5b5e63'],
  [0.33, 0.98, '#7c8086'],
  [0.26, 0.93, '#9da1a7'],
  [0.0001, 0.93, '#6c6f74'],
]
const SEGMENTS = 28

/** What a wheel looks like at speed, just in front of its spokes. Outside towards +x. */
export function createWheelBlur(radius: number, depth: number): BufferGeometry {
  const geometry = new LatheGeometry(
    rings.map(([r, x]) => new Vector2(r * radius, x * depth)),
    SEGMENTS,
  ).rotateZ(-Math.PI / 2)
  const shades = rings.flatMap(([, , shade]) => new Color(shade).toArray())
  return geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: SEGMENTS + 1 }, () => shades).flat(), 3))
}

export const createWheelBlurMaterial = () =>
  new MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.5, transparent: true, opacity: 0, visible: false })
