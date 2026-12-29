import { createQuads } from './instances'
import { AIR, FALL_CYCLES, SPLASH_CYCLES } from './motion'
import { createRandom } from './textures'
import { MELT, RIBBON, type WorldUniforms } from './uniforms'

const DROPS = 1400
const SPLASHES = 320

/** Rain or snow in the box of air around the car. One turns into the other by changing shape: in between, it is sleet. */
export function createFall(uniforms: WorldUniforms) {
  const random = createRandom(3)
  return createQuads(
    uniforms,
    DROPS,
    index => [random(), random(), random(), index / DROPS],
    /* glsl */ `
      attribute vec4 seed;
      uniform float rain, snow, fall, drift, wind, fallSpeed, daylight, power;
      varying vec2 vCorner;
      varying vec4 vColour;
      ${MELT}
      ${RIBBON}
      void main() {
        float cycles = ${(FALL_CYCLES - 1).toFixed(1)} + floor(fract(seed.w * 97.0) * 3.0);
        float height = 1.0 - fract(seed.y + fall * cycles);
        float sway = sin(6.2832 * (seed.x * 7.0 + fall * cycles * 2.0)) * 0.12 * snow;
        vec3 centre = vec3(
          (seed.x - 0.5) * ${AIR.width.toFixed(1)} + sway,
          height * ${AIR.height.toFixed(1)},
          (fract(seed.z - drift / ${AIR.length.toFixed(1)}) - 0.5) * ${AIR.length.toFixed(1)});
        vec3 velocity = vec3(0.0, -fallSpeed * cycles / ${FALL_CYCLES.toFixed(1)}, -wind);
        float flake = 0.009 + 0.012 * fract(seed.w * 31.0);
        vec3 axis = mix(velocity * 0.02, normalize(velocity) * (flake + wind * 0.009), snow);
        vCorner = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(ribbon(centre, axis, mix(0.0025, flake, snow), position.xy), 1.0);
        float strength = smoothstep(seed.w, seed.w + 0.08, rain * 1.08) * mix(0.42, 0.85, snow) * mix(0.6, 1.0, daylight);
        strength *= smoothstep(1.2, 4.0, distance(cameraPosition, centre)) * smoothstep(0.0, 0.05, height) * smoothstep(1.0, 0.8, height);
        strength *= 1.0 - smoothstep(0.35, 0.5, abs(fract(seed.z - drift / ${AIR.length.toFixed(1)}) - 0.5));
        strength *= melt(gl_Position.xy / gl_Position.w) * power;
        vColour = vec4(vec3(0.8, 0.87, 0.95) * strength, strength * mix(0.3, 1.0, snow));
      }
    `,
    /* glsl */ `
      uniform float snow;
      varying vec2 vCorner;
      varying vec4 vColour;
      void main() {
        vec2 square = vCorner * vCorner;
        float streak = (1.0 - square.x) * (1.0 - square.y);
        float flake = 1.0 - smoothstep(0.2, 1.0, square.x + square.y);
        gl_FragColor = vColour * mix(streak, flake, snow);
      }
    `,
  )
}

/** Rings opening on the ground where drops land. They give way to the smeared road as speed grows. */
export function createSplashes(uniforms: WorldUniforms) {
  const random = createRandom(11)
  return createQuads(
    uniforms,
    SPLASHES,
    index => [random(), random(), random(), index / SPLASHES],
    /* glsl */ `
      attribute vec4 seed;
      uniform float rain, snow, splash, speed, daylight, power;
      varying vec2 vCorner;
      varying float vAge;
      varying float vStrength;
      ${MELT}
      void main() {
        float time = splash * ${SPLASH_CYCLES.toFixed(1)} + seed.z;
        vAge = fract(time);
        float life = mod(floor(time), ${SPLASH_CYCLES.toFixed(1)});
        vec2 spot = fract(seed.xy + life * vec2(0.618, 0.755)) - 0.5;
        spot *= vec2(13.0, 15.0);
        float size = 0.02 + 0.07 * vAge;
        vec3 place = vec3(spot.x, 0.004, spot.y - speed * vAge * 0.35) + vec3(position.x, 0.0, position.y) * size;
        vCorner = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
        float outside = smoothstep(0.8, 1.1, max(abs(spot.x) / 0.95, abs(spot.y) / 2.3));
        vStrength = step(seed.w, rain) * (1.0 - snow) * (1.0 - smoothstep(4.0, 14.0, abs(speed))) * outside;
        vStrength *= (1.0 - vAge) * mix(0.35, 0.6, daylight) * (1.0 - smoothstep(4.0, 7.5, length(spot))) * melt(gl_Position.xy / gl_Position.w) * power;
      }
    `,
    /* glsl */ `
      varying vec2 vCorner;
      varying float vAge;
      varying float vStrength;
      void main() {
        float ring = 1.0 - smoothstep(0.0, 0.28, abs(length(vCorner) - 0.72));
        gl_FragColor = vec4(vec3(0.78, 0.85, 0.93), 0.4) * ring * vStrength;
      }
    `,
  )
}
