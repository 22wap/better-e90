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

/** Top of the readings strip, 106 px above the bottom of the screen, from -1 (bottom) to 1 (top). */
const STRIP = -1 + (2 * 106) / 720

/**
 * The room is black: things only exist near the car.
 * - outside: metres from the car's footprint to a point of the ground
 * - near: 1 against the car, 0 once `reach` metres away, sideways and along the road
 * - melt: 0 on the edges of the canvas and on the readings strip, for what comes close to the camera
 */
export const DARK = /* glsl */ `
float outside(vec2 place) {
  return length(max(abs(place) - vec2(0.8, 2.1), 0.0));
}
float near(vec2 place, vec2 reach) {
  float away = 1.0 - min(1.0, length(max(abs(place) - vec2(0.8, 2.1), 0.0) / reach));
  return away * away * (3.0 - 2.0 * away);
}
float melt(vec2 ndc) {
  vec2 edge = 1.0 - smoothstep(vec2(0.75, 0.6), vec2(1.0), abs(ndc));
  return edge.x * edge.y * smoothstep(${STRIP.toFixed(3)}, ${(STRIP + 0.2).toFixed(3)}, ndc.y);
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
