import { createQuads } from './instances'
import { DASH_PERIOD, ROAD_PERIOD } from './motion'
import { createRandom } from './textures'
import { MELT, RIBBON, type WorldUniforms } from './uniforms'

const LOOSE = 70
/** Roadside reflectors, one every other lane dash on each side. */
const POSTS = (2 * ROAD_PERIOD) / (2 * DASH_PERIOD)

/** Thin trails of light on both sides of the road, rolling by at the true speed. */
export function createStreaks(uniforms: WorldUniforms) {
  const random = createRandom(21)
  /** Sideways, height, along the road, and how early it shows up as speed grows (below 0: a reflector). */
  function seed(index: number) {
    const side = index % 2 ? 1 : -1
    if (index < POSTS) return [side > 0 ? 6.6 : -3.4, 0.75, Math.floor(index / 2) * 2 * DASH_PERIOD, -1]
    return [side * (side > 0 ? 6 + random() * 7 : 3 + random() * 8), 0.04 + 1.5 * random() ** 2, random() * ROAD_PERIOD, random()]
  }
  return createQuads(
    uniforms,
    POSTS + LOOSE,
    seed,
    /* glsl */ `
      attribute vec4 seed;
      uniform float speed, travel, bend, rush, daylight, power;
      varying vec2 vCorner;
      varying vec4 vColour;
      ${MELT}
      ${RIBBON}
      void main() {
        float half_ = ${(ROAD_PERIOD / 2).toFixed(1)};
        float z = mod(seed.z - travel + half_, 2.0 * half_) - half_;
        vec3 centre = vec3(seed.x + bend * z * z, seed.y, z);
        bool reflector = seed.w < 0.0;
        /* Longer than the way covered in one frame at 30 Hz: the eye sees a trail, not hops. */
        float size = 0.12 + abs(speed) * (reflector ? 0.02 : 0.045);
        vec3 axis = normalize(vec3(2.0 * bend * z, 0.0, 1.0)) * size;
        vCorner = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(ribbon(centre, axis, reflector ? 0.022 : 0.008, position.xy), 1.0);
        float strength = reflector ? 0.75 * smoothstep(0.0, 0.25, rush) : 0.6 * smoothstep(seed.w, seed.w + 0.25, rush * 1.25);
        strength *= 1.0 - smoothstep(18.0, half_, abs(z));
        strength *= smoothstep(1.5, 4.5, distance(cameraPosition, centre)) * melt(gl_Position.xy / gl_Position.w) * power;
        vColour = vec4(mix(vec3(0.72, 0.8, 0.92), vec3(0.95), daylight) * strength, strength * daylight * 0.5);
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
