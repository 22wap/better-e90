import { DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three'
import { clamp, mix, ramp } from './motion'

/** Same picture every time: the road must not look different after a restart. */
export function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const NOISE_SIZE = 256

/** Seamless noise: a few grids of random values, from coarse to fine. */
function createNoise(seed: number, layers: readonly (readonly [cells: number, weight: number])[]) {
  const random = createRandom(seed)
  const result = new Float32Array(NOISE_SIZE * NOISE_SIZE)
  for (const [cells, weight] of layers) {
    const lattice = Float32Array.from({ length: cells * cells }, random)
    const at = (x: number, y: number) => lattice[(y % cells) * cells + (x % cells)]!
    for (let y = 0; y < NOISE_SIZE; y++) {
      for (let x = 0; x < NOISE_SIZE; x++) {
        const u = (x * cells) / NOISE_SIZE
        const v = (y * cells) / NOISE_SIZE
        const [left, top] = [Math.floor(u), Math.floor(v)]
        const across = ramp(0, 1, u - left)
        const row = (line: number) => mix(at(left, line), at(left + 1, line), across)
        result[y * NOISE_SIZE + x]! += weight * mix(row(top), row(top + 1), ramp(0, 1, v - top))
      }
    }
  }
  return result
}

/** Asphalt that repeats seamlessly: height in red, slopes in green and blue, and in alpha where water and snow settle. */
export function createAsphaltTexture() {
  const height = createNoise(7, [[8, 0.28], [32, 0.2], [128, 0.3], [256, 0.22]])
  const patches = createNoise(5, [[5, 0.4], [11, 0.3], [23, 0.2], [47, 0.1]])
  const at = (x: number, y: number) => height[((y + NOISE_SIZE) % NOISE_SIZE) * NOISE_SIZE + ((x + NOISE_SIZE) % NOISE_SIZE)]!
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4)
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const pixel = (y * NOISE_SIZE + x) * 4
      data[pixel] = 255 * clamp(at(x, y))
      data[pixel + 1] = 255 * clamp(0.5 + at(x + 1, y) - at(x - 1, y))
      data[pixel + 2] = 255 * clamp(0.5 + at(x, y + 1) - at(x, y - 1))
      data[pixel + 3] = 255 * clamp(patches[y * NOISE_SIZE + x]!)
    }
  }
  const texture = new DataTexture(data, NOISE_SIZE, NOISE_SIZE)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** Size on the ground of the picture below, in metres. */
export const SHADOW = { width: 3.4, length: 6.2 }

/** Soft contact shadow of the car, in alpha: wide under the body, black under the tyres. */
export function createShadowTexture() {
  const [width, height] = [64, 128]
  const data = new Uint8Array(width * height * 4)
  const box = (x: number, z: number, halfWidth: number, halfLength: number, radius: number) =>
    Math.hypot(Math.max(0, x - halfWidth + radius), Math.max(0, z - halfLength + radius)) - radius
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = Math.abs((column + 0.5) / width - 0.5) * SHADOW.width
      const z = Math.abs((row + 0.5) / height - 0.5) * SHADOW.length
      const body = 1 - ramp(-0.55, 0.65, box(x, z, 0.9, 2.2, 0.5))
      const tyre = 1 - ramp(-0.05, 0.3, box(x - 0.75, Math.abs(z - 1.38), 0.12, 0.16, 0.08))
      data[(row * width + column) * 4 + 3] = 255 * clamp(1 - (1 - 0.88 * body) * (1 - 0.7 * tyre))
    }
  }
  const texture = new DataTexture(data, width, height)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

/** Light seen in a direction by the car's paint: a photo studio with one long ceiling light and a strip on each side. */
export function studioLight(x: number, y: number, z: number) {
  const soft = (value: number, half: number, edge: number) => 1 - ramp(half - edge, half + edge, Math.abs(value))
  let light = y < 0 ? 0.05 + 0.3 * Math.exp(y * 9) : 0.12 + 0.23 * Math.exp(-y * 3.5)
  if (y > 0.05) light += 5 * soft(x / y, 0.42, 0.12) * soft(z / y, 2.2, 0.5)
  const side = Math.abs(x)
  if (side > 0.05) light += 2.2 * soft(y / side - 0.42, 0.13, 0.06) * soft(z / side, 2.6, 0.7)
  if (Math.abs(z) > 0.05) light += 0.9 * soft(y / Math.abs(z) - 0.3, 0.12, 0.08) * soft(x / z, 0.8, 0.3)
  return light
}

/** Equirectangular, which three turns into a PMREM by itself at the first frame. */
export function createEnvironmentTexture() {
  const [width, height] = [512, 256]
  const data = new Uint16Array(width * height * 4)
  const one = DataUtils.toHalfFloat(1)
  for (let row = 0; row < height; row++) {
    const latitude = ((row + 0.5) / height - 0.5) * Math.PI
    const [y, ring] = [Math.sin(latitude), Math.cos(latitude)]
    for (let column = 0; column < width; column++) {
      const longitude = ((column + 0.5) / width - 0.5) * 2 * Math.PI
      const light = studioLight(Math.cos(longitude) * ring, y, Math.sin(longitude) * ring)
      const pixel = (row * width + column) * 4
      data[pixel] = DataUtils.toHalfFloat(light * 0.97)
      data[pixel + 1] = DataUtils.toHalfFloat(light)
      data[pixel + 2] = DataUtils.toHalfFloat(light * 1.04)
      data[pixel + 3] = one
    }
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, HalfFloatType, EquirectangularReflectionMapping)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
