import { shallowRef, watch, type Ref } from 'vue'

const SAMPLE = 16
const HUES = 12
/** Below this, the cover is seen as black and white. */
const MIN_CHROMA = 0.06
const LIGHTNESS = 8
const MAX_SATURATION = 32

/** The most present colour of an image, brought down to a very dark background. null for a grey image. */
export function darkTint(pixels: ArrayLike<number>): string | null {
  const weights = new Float64Array(HUES)
  const sums = Array.from({ length: HUES }, () => [0, 0, 0] as [number, number, number])
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i]!
    const green = pixels[i + 1]!
    const blue = pixels[i + 2]!
    const chroma = Math.max(red, green, blue) - Math.min(red, green, blue)
    if (!chroma) continue
    const bin = Math.floor((hue(red, green, blue) / 360) * HUES)
    const sum = sums[bin]!
    weights[bin]! += chroma
    sum[0] += red * chroma
    sum[1] += green * chroma
    sum[2] += blue * chroma
  }
  const strongest = weights.indexOf(Math.max(...weights))
  const weight = weights[strongest]!
  if (weight / (pixels.length / 4) / 255 < MIN_CHROMA) return null
  const [red, green, blue] = sums[strongest]!.map(sum => sum / weight) as [number, number, number]
  const high = Math.max(red, green, blue)
  const low = Math.min(red, green, blue)
  const saturation = Math.min(MAX_SATURATION, ((high - low) / (high + low)) * 100)
  return `hsl(${Math.round(hue(red, green, blue))} ${Math.round(saturation)}% ${LIGHTNESS}%)`
}

function hue(red: number, green: number, blue: number) {
  const high = Math.max(red, green, blue)
  const chroma = high - Math.min(red, green, blue)
  const sector = high === red ? (green - blue) / chroma : high === green ? (blue - red) / chroma + 2 : (red - green) / chroma + 4
  return (sector * 60 + 360) % 360
}

async function readTint(cover: string) {
  const image = new Image()
  // Without it, the pixels of a cover from another address cannot be read.
  image.crossOrigin = 'anonymous'
  image.src = cover
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SAMPLE
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(image, 0, 0, SAMPLE, SAMPLE)
  return darkTint(context.getImageData(0, 0, SAMPLE, SAMPLE).data)
}

/** Background colour for a cover, null when it has none to give or cannot be read. */
export function useCoverTint(cover: Ref<string | null>) {
  const tint = shallowRef<string | null>(null)
  watch(
    cover,
    async (address, _, onCleanup) => {
      let current = true
      onCleanup(() => (current = false))
      const next = address ? await readTint(address).catch(() => null) : null
      if (current) tint.value = next
    },
    { immediate: true },
  )
  return tint
}
