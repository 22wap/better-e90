import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'

const WIDTH = 512
const HEIGHT = 108
const BAND = 44
/** A canvas does not wait for a font: to be loaded before the first plate is written. */
export const PLATE_FONT = '600 72px Barlow'

/** French plate drawn in code. Its text may change at any time. */
export function createPlate() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const pen = canvas.getContext('2d')!
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const material = new MeshStandardMaterial({ map: texture, roughness: 0.5 })

  function write(text: string) {
    pen.fillStyle = '#e9e9e4'
    pen.fillRect(0, 0, WIDTH, HEIGHT)
    pen.fillStyle = '#123f9c'
    pen.fillRect(0, 0, BAND, HEIGHT)
    pen.fillRect(WIDTH - BAND, 0, BAND, HEIGHT)
    pen.textAlign = 'center'
    pen.textBaseline = 'alphabetic'
    pen.fillStyle = '#e9e9e4'
    pen.font = '600 30px sans-serif'
    pen.fillText('F', BAND / 2, 92)
    pen.fillStyle = '#0c0d0e'
    pen.font = `${PLATE_FONT}, sans-serif`
    pen.textBaseline = 'middle'
    pen.fillText(text, WIDTH / 2, 55, 400)
    texture.needsUpdate = true
  }

  write('')
  return {
    material,
    write,
    dispose() {
      texture.dispose()
      material.dispose()
    },
  }
}
