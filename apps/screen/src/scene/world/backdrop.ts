import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three'
import { MELT, type WorldUniforms } from './uniforms'

/** The horizon behind everything: a pale haze by day, almost nothing at night. */
export function createBackdrop(uniforms: WorldUniforms) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      varying vec3 vDirection;
      void main() {
        vNdc = position.xy;
        vec4 eye = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vDirection = transpose(mat3(viewMatrix)) * (eye.xyz / eye.w);
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float daylight, power, rain, snow, road, frost, warmth;
      varying vec2 vNdc;
      varying vec3 vDirection;
      ${MELT}
      void main() {
        float height = normalize(vDirection).y;
        float haze = height > 0.0 ? exp(-height * mix(5.5, 3.6, daylight)) : exp(height * mix(4.0, 9.0, road));
        vec3 day = mix(vec3(0.6, 0.63, 0.66), vec3(0.42, 0.45, 0.48), rain * (1.0 - snow));
        day += vec3(0.03, 0.0, -0.03) * warmth + vec3(-0.03, 0.0, 0.04) * frost;
        vec3 colour = mix(vec3(0.085, 0.105, 0.14), day, daylight);
        float alpha = haze * melt(vNdc) * mix(0.55, 0.9, daylight) * power;
        float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor = vec4(colour * alpha + dither / 255.0, alpha);
      }
    `,
  })
  const object = new Mesh(geometry, material)
  object.frustumCulled = false
  object.renderOrder = -10
  return {
    object,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
