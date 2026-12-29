import { createQuads } from './instances'
import { ROAD_PERIOD } from './motion'
import { createRandom } from './textures'
import { DARK, RIBBON, type WorldUniforms } from './uniforms'

const COUNT = 110

/** A few thin trails of light close to the car, rolling by at the true speed. */
export function createStreaks(uniforms: WorldUniforms) {
  const random = createRandom(21)
  /** Sideways, height, along the road, and how early it shows up as speed grows. */
  const seed = (index: number) => [(index % 2 ? 1 : -1) * (1.7 + 2.2 * random()), 0.04 + 0.9 * random() ** 2, random() * ROAD_PERIOD, random()]
  return createQuads(
    uniforms,
    COUNT,
    seed,
    /* glsl */ `
      attribute vec4 seed;
      uniform float speed, travel, bend, rush, daylight, power;
      varying vec2 vCorner;
      varying vec4 vColour;
      ${DARK}
      ${RIBBON}
      void main() {
        float middle = ${(ROAD_PERIOD / 2).toFixed(1)};
        float z = mod(seed.z - travel + middle, 2.0 * middle) - middle;
        vec3 centre = vec3(seed.x + bend * z * z, seed.y, z);
        /* Longer than the way covered in one frame at 30 Hz: the eye sees a trail, not hops. */
        float size = 0.12 + abs(speed) * 0.035;
        vec3 axis = normalize(vec3(2.0 * bend * z, 0.0, 1.0)) * size;
        vCorner = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(ribbon(centre, axis, 0.007, position.xy), 1.0);
        float strength = 0.5 * smoothstep(seed.w, seed.w + 0.25, rush * 1.25) * near(centre.xz, vec2(3.4, z > 0.0 ? 7.0 : 4.0));
        strength *= smoothstep(1.5, 4.5, distance(cameraPosition, centre)) * melt(gl_Position.xy / gl_Position.w) * power;
        vColour = vec4(mix(vec3(0.62, 0.72, 0.9), vec3(0.92), daylight) * strength, 0.0);
      }
    `,
    /* glsl */ `
      varying vec2 vCorner;
      varying vec4 vColour;
      void main() {
        float ends = 1.0 - vCorner.y * vCorner.y;
        gl_FragColor = vColour * ends * ends * (1.0 - vCorner.x * vCorner.x);
      }
    `,
  )
}
