import { CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three'

const SIZE = { width: 0.52, height: 0.11 }

/** French plate drawn in code. */
export function createPlate(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 108
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#e9e9e4'
  pen.fillRect(0, 0, 512, 108)
  pen.fillStyle = '#123f9c'
  pen.fillRect(0, 0, 44, 108)
  pen.fillRect(468, 0, 44, 108)
  pen.fillStyle = '#e9e9e4'
  pen.font = '600 30px sans-serif'
  pen.textAlign = 'center'
  pen.fillText('F', 22, 92)
  pen.fillStyle = '#0c0d0e'
  pen.font = '600 72px "Barlow", "Arial Narrow", sans-serif'
  pen.textBaseline = 'middle'
  pen.fillText(text, 256, 55, 400)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const material = new MeshStandardMaterial({ map: texture, roughness: 0.5 })
  const geometry = new PlaneGeometry(SIZE.width, SIZE.height)
  return {
    build: () => new Mesh(geometry, material),
    dispose() {
      texture.dispose()
      material.dispose()
    },
  }
}
