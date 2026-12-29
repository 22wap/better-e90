import type { StyleImageMetadata } from 'maplibre-gl'
import { markers, plate } from './style'

type Drawing = { name: string; image: ImageData; options: Partial<StyleImageMetadata> }

/** Drawn twice as large as shown, for clean edges. */
const DETAIL = 2

function draw(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width * DETAIL
  canvas.height = height * DETAIL
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.scale(DETAIL, DETAIL)
  paint(context)
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

/** The few images the map needs: the plate behind a road number, the head of the turn arrow, the pin. */
export function drawings(): Drawing[] {
  return [
    {
      name: 'plate',
      image: draw(24, 24, context => {
        context.beginPath()
        context.roundRect(1, 1, 22, 22, 5)
        context.fillStyle = plate.fill
        context.fill()
        context.lineWidth = 1.5
        context.strokeStyle = plate.border
        context.stroke()
      }),
      options: { pixelRatio: DETAIL, stretchX: [[14, 34]], stretchY: [[14, 34]], content: [4, 4, 44, 44] },
    },
    {
      name: 'head',
      image: draw(36, 36, context => {
        context.beginPath()
        context.moveTo(18, 5)
        context.lineTo(32, 29)
        context.lineTo(4, 29)
        context.closePath()
        context.lineJoin = 'round'
        context.lineWidth = 3
        context.fillStyle = context.strokeStyle = markers.light
        context.fill()
        context.stroke()
      }),
      options: { pixelRatio: DETAIL },
    },
    {
      name: 'pin',
      image: draw(44, 56, context => {
        context.beginPath()
        context.arc(22, 21, 18, Math.PI * 0.82, Math.PI * 0.18)
        context.lineTo(22, 54)
        context.closePath()
        context.lineJoin = 'round'
        context.lineWidth = 3
        context.strokeStyle = markers.dark
        context.stroke()
        context.fillStyle = markers.light
        context.fill()
        context.beginPath()
        context.arc(22, 21, 6.5, 0, Math.PI * 2)
        context.fillStyle = markers.dark
        context.fill()
      }),
      options: { pixelRatio: DETAIL },
    },
  ]
}
