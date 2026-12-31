/** Always the same draws: a picture must not depend on when the bench was started. */
export function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const LEVELS = 8
const SIZE = 512

/** Smooth bumps, `cells` of them along a side, repeating without a seam. */
function bumps(cells: number, random: () => number) {
  const heights = Float32Array.from({ length: cells * cells }, random)
  const tile = new Float32Array(SIZE * SIZE)
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < SIZE; y++) {
    const fromTop = (y * cells) / SIZE
    const top = Math.floor(fromTop) * cells
    const bottom = ((Math.floor(fromTop) + 1) % cells) * cells
    const down = ease(fromTop % 1)
    for (let x = 0; x < SIZE; x++) {
      const fromLeft = (x * cells) / SIZE
      const left = Math.floor(fromLeft)
      const right = (left + 1) % cells
      const across = ease(fromLeft % 1)
      const above = heights[top + left]! * (1 - across) + heights[top + right]! * across
      const below = heights[bottom + left]! * (1 - across) + heights[bottom + right]! * across
      tile[y * SIZE + x] = above * (1 - down) + below * down - 0.5
    }
  }
  return tile
}

/** Texels to a metre when seen from close. */
export const TEXELS = 160

/** A rough mineral surface, for asphalt and concrete: how bright each spot is, around 1. Then the same twice smaller, and so on: seen from afar. */
export const rough: readonly Float32Array[] = (() => {
  const random = randomFrom(90)
  const layers = [bumps(6, random), bumps(24, random), bumps(90, random)] as const
  const first = new Float32Array(SIZE * SIZE)
  for (let i = 0; i < first.length; i++) {
    const grain = random()
    // Now and then a pale stone, or a hole.
    const stone = grain > 0.985 ? 0.5 : grain < 0.03 ? -0.35 : (grain - 0.5) * 0.4
    first[i] = 1 + layers[0][i]! * 0.3 + layers[1][i]! * 0.22 + layers[2][i]! * 0.3 + stone
  }
  const levels = [first]
  for (let size = SIZE / 2; levels.length < LEVELS; size /= 2) {
    const finer = levels.at(-1)!
    const level = new Float32Array(size * size)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const at = y * 4 * size + x * 2
        level[y * size + x] = (finer[at]! + finer[at + 1]! + finer[at + 2 * size]! + finer[at + 2 * size + 1]!) / 4
      }
    }
    levels.push(level)
  }
  return levels
})()

export const sizeOf = (level: number) => SIZE >> level
/** The level whose texels are about as wide as `metres`. */
export const levelFor = (metres: number) => Math.min(LEVELS - 1, 31 - Math.clz32((metres * TEXELS * Math.SQRT2) | 1))
