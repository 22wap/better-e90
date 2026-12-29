import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import type { WorldUniforms } from './uniforms'

/** Many small quads placed by the vertex shader from one `seed` each. Drawn after the car, which hides those behind it. */
export function createQuads(uniforms: WorldUniforms, count: number, seed: (index: number) => readonly number[], vertexShader: string, fragmentShader: string) {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, index) => seed(index)).flat()), 4))
  geometry.instanceCount = count
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide })
  const object = new Mesh(geometry, material)
  object.frustumCulled = false
  object.renderOrder = 5
  return {
    object,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
