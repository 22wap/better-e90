import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  type Object3D,
} from 'three'

const SIZE = { width: 256, height: 128 }
const LEVEL = { night: 0.7, day: 1.15, driving: 0.75, asleep: 0.55 }

/** A light card: bright within `half` of its centre, with a soft edge. */
const card = (value: number, half: number, edge: number) => 1 - MathUtils.smoothstep(Math.abs(value), half - edge, half + edge)

/**
 * Light coming from a direction: a dark studio with a few long cards. Narrow ones draw a line on the roof and the shoulders;
 * a low band all around is what the flanks and the back show to a camera at eye level, stronger ahead on the left and behind,
 * where the usual three-quarter view looks for it. The dark between them is what makes the paint look deep.
 */
function studioLight(x: number, y: number, z: number) {
  let light = y < 0 ? 0.05 + 0.24 * Math.exp(y * 3) : 0.05 + 0.13 * Math.exp(-y * 4)
  const heading = Math.hypot(x, z)
  light +=
    (0.62 + 1.1 * Math.max(0, (x * 0.6 + z * 0.8) / heading) ** 2 + 1.1 * Math.max(0, (-x * 0.45 - z * 0.9) / heading) ** 3) *
    card(y - 0.13, 0.12, 0.09)
  if (y > 0.05) light += 4.2 * card(x / y + 0.12, 0.3, 0.12) * card(z / y + 0.3, 2.4, 0.9)
  const side = Math.abs(x)
  if (side > 0.05) light += (x > 0 ? 4.2 : 3) * card(y / side - 0.5, 0.09, 0.05) * card(z / side, 3.2, 1)
  const depth = Math.abs(z)
  if (depth > 0.05) light += (z < 0 ? 1.5 : 1.2) * card(y / depth - 0.42, 0.13, 0.09) * card(x / depth, 0.85, 0.45)
  return light
}

function createStudioTexture() {
  const { width, height } = SIZE
  const data = new Uint16Array(width * height * 4)
  const one = DataUtils.toHalfFloat(1)
  for (let row = 0; row < height; row++) {
    const latitude = ((row + 0.5) / height - 0.5) * Math.PI
    const ring = Math.cos(latitude)
    for (let column = 0; column < width; column++) {
      const longitude = ((column + 0.5) / width - 0.5) * 2 * Math.PI
      const light = DataUtils.toHalfFloat(studioLight(Math.cos(longitude) * ring, Math.sin(latitude), Math.sin(longitude) * ring))
      data.fill(light, (row * width + column) * 4, (row * width + column) * 4 + 3)
      data[(row * width + column) * 4 + 3] = one
    }
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, HalfFloatType, EquirectangularReflectionMapping)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

/** Lights the car and nothing else: the cards exist only in its own reflections. */
export function createStudio(car: Object3D) {
  const texture = createStudioTexture()
  const materials = new Set<MeshStandardMaterial>()
  car.traverse(node => {
    if (!(node instanceof Mesh)) return
    for (const material of [node.material].flat()) if (material instanceof MeshStandardMaterial) materials.add(material)
  })
  for (const material of materials) material.envMap = texture

  let level = 0
  return {
    update({ daylight, parked, awake }: { daylight: number; parked: boolean; awake: boolean }, dt: number): boolean {
      const goal = MathUtils.lerp(LEVEL.night, LEVEL.day, daylight) * (awake ? 1 : LEVEL.asleep) * (parked ? 1 : LEVEL.driving)
      level += (goal - level) * (1 - Math.exp(-3 * dt))
      if (Math.abs(goal - level) < 0.004) level = goal
      for (const material of materials) material.envMapIntensity = level
      return level !== goal
    },
    dispose: () => texture.dispose(),
  }
}
