import { CanvasTexture, SRGBColorSpace } from 'three'
import { LETTERS, roundel, ROUNDEL_SIZE } from '../../../stage/roundel'

const PIXELS = 512

/** The picture of the badge, from the same shapes as the flat logo. */
export function createRoundelTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PIXELS
  const pen = canvas.getContext('2d')!
  pen.scale(PIXELS / ROUNDEL_SIZE, PIXELS / ROUNDEL_SIZE)
  pen.translate(ROUNDEL_SIZE / 2, ROUNDEL_SIZE / 2)
  for (const { d, fill, angle } of roundel) {
    pen.save()
    if (angle !== undefined) {
      pen.rotate((angle * Math.PI) / 180)
      pen.translate(0, -LETTERS)
    }
    pen.fillStyle = fill
    pen.fill(new Path2D(d), 'evenodd')
    pen.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
