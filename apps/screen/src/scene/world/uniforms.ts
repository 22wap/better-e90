import { Vector3 } from 'three'
import { createMotion, type Motion } from './motion'

const names = Object.keys(createMotion()) as (keyof Motion)[]

/** One set of uniforms shared by every material of the world: written once per frame. */
export function createWorldUniforms() {
  const motion = Object.fromEntries(names.map(name => [name, { value: 0 }])) as Record<keyof Motion, { value: number }>
  return {
    ...motion,
    /** Light sent to the ground by the lamps: rear left, rear right, front left, front right. */
    glow: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] },
  }
}

export type WorldUniforms = ReturnType<typeof createWorldUniforms>

export function writeMotion(uniforms: WorldUniforms, motion: Readonly<Motion>) {
  for (const name of names) uniforms[name].value = motion[name]
}

/** Everything melts into the page before the edge of the canvas. */
export const MELT = /* glsl */ `
float melt(vec2 ndc) {
  vec2 cube = abs(ndc * ndc * ndc);
  return 1.0 - smoothstep(0.38, 1.0, pow(cube.x + cube.y, 0.3333));
}
`

/** A thin quad along `axis`, turned to the eye and never thinner than a pixel, so that it does not flicker. */
export const RIBBON = /* glsl */ `
vec3 ribbon(vec3 centre, vec3 axis, float halfWidth, vec2 corner) {
  vec3 toEye = cameraPosition - centre;
  vec3 side = normalize(cross(axis, toEye)) * max(halfWidth, length(toEye) * 0.0008);
  return centre + axis * corner.y + side * corner.x;
}
`
