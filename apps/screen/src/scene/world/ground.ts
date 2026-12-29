import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils } from 'three'
import type { SceneState } from '../state'
import { DASH, DASH_PERIOD, ROAD_PERIOD } from './motion'
import { createAsphaltTexture, createShadowTexture, SHADOW } from './textures'
import { DARK, type WorldUniforms } from './uniforms'

/** Metres. Beyond, even the headlights have died out. */
const SIZE = { width: 26, length: 34 }

const vertexShader = /* glsl */ `
varying vec2 vGround;
varying vec3 vClip;
varying vec3 vSeen;
void main() {
  vGround = position.xz;
  vec4 seen = viewMatrix * vec4(position, 1.0);
  vSeen = seen.xyz;
  gl_Position = projectionMatrix * seen;
  vClip = gl_Position.xyw;
}
`

const PARAMETERS = /* glsl */ `
#include <common>
#include <lights_pars_begin>
uniform sampler2D asphalt;
uniform float speed, travel, road, bend, daylight, power, wet, snowCover, frost, warmth;
uniform vec3 glow[4];
varying vec2 vGround;
varying vec3 vClip;
varying vec3 vSeen;
${DARK}

/** Metres painted from 0 to s. Averaging it over a length gives exact motion blur and smoothing, whatever the speed. */
float painted(float s) {
  return floor(s / ${DASH_PERIOD.toFixed(1)}) * ${DASH.toFixed(1)} + min(mod(s, ${DASH_PERIOD.toFixed(1)}), ${DASH.toFixed(1)});
}

float line(float x, float centre, float halfWidth, float footprint) {
  float low = max(x - footprint * 0.5, centre - halfWidth);
  float high = min(x + footprint * 0.5, centre + halfWidth);
  return max(0.0, high - low) / footprint;
}

/** The asphalt picture repeated every 'size' metres and averaged over 'span' metres. */
vec4 blurred(vec2 place, vec2 size, vec2 span) {
  vec2 reach = span / size;
  return textureGrad(asphalt, place / size, vec2(reach.x, 0.0), vec2(0.0, reach.y));
}

/** Light of one lamp on the ground: a pool in front of it and, on a wet road, its long reflection. */
vec3 lampOnGround(vec3 lamp, float facing, vec3 colour, vec3 point, vec3 mirrored, vec3 albedo, float wetness) {
  if (colour.r == 0.0) return vec3(0.0);
  vec3 offset = point - lamp;
  float pool = smoothstep(-0.3, 0.5, offset.z * facing) / (0.35 + dot(offset, offset) * dot(offset, offset) * 0.22);
  vec2 heading = mirrored.xz / max(0.001, length(mirrored.xz));
  float along = -dot(offset.xz, heading);
  float across = offset.x * heading.y - offset.z * heading.x;
  float rise = mirrored.y / max(0.001, length(mirrored.xz)) * along - lamp.y;
  float visible = smoothstep(0.0, 1.5, (cameraPosition.z - lamp.z) * facing) * smoothstep(0.0, 0.8, along);
  float reflection = visible * (exp(-across * across * 45.0 - rise * rise * 5.0) + 0.25 * exp(-across * across * 9.0 - rise * rise * 1.5));
  return colour * mix(1.0, 0.5, daylight) * (min(albedo, 0.09) * pool * 7.0 + reflection * wetness * 0.55);
}
`

/** Where light can fall. Most of the ground is out of it, and costs nothing more. */
const DARKNESS = /* glsl */ `
float pool = near(vGround, vec2(2.8, vGround.y > 0.0 ? mix(4.0, 6.0, road) : mix(3.8, 3.2, road)));
float dying = 1.0 - smoothstep(1.0, vGround.y > 0.0 ? 10.0 : 5.0, outside(vGround));
bool lit = glow[0] + glow[1] + glow[2] + glow[3] != vec3(0.0);
#if NUM_SPOT_LIGHTS > 0
  lit = lit || spotLights[0].color != vec3(0.0);
#endif
if (pool == 0.0 && (!lit || dying == 0.0)) {
  gl_FragColor = vec4(0.0);
  return;
}
`

/** What the road is made of here: `albedo`, `wetness`. What the weather and the speed do not call for is skipped, the same for every pixel. */
const SURFACE = /* glsl */ `
float along = vGround.y + travel;
float across = vGround.x - bend * vGround.y * vGround.y;
float smear = smoothstep(3.0, 22.0, abs(speed));
float acrossSize = max(fwidth(vGround.x), 0.002);
/* Metres seen by the eye at once: a pixel at rest, a long trail at speed. It keeps every pattern from flickering. */
float blur = max(abs(speed) / 14.0, max(fwidth(vGround.y), 0.01));
vec3 grain = texture2D(asphalt, vec2(across, along) / 2.0).rgb;
float patches = blurred(vec2(across, along), vec2(11.0, ${(ROAD_PERIOD / 8).toFixed(1)}), vec2(acrossSize, blur)).a;
float texel = grain.r - 0.5;
if (smear > 0.0) {
  float streaks = blurred(vec2(across, along), vec2(1.6, ${(ROAD_PERIOD / 2).toFixed(1)}), vec2(acrossSize, blur)).r;
  texel = mix(grain.r, streaks, smear) - 0.5;
}

float wetness = wet * (1.0 - 0.55 * smoothstep(0.4, 0.75, patches));
vec3 albedo = vec3(0.044, 0.045, 0.047) * (1.0 + texel * 1.1 + (patches - 0.5) * 0.5) * (1.0 - 0.6 * wetness);

if (road > 0.0) {
  float dashes = (painted(along + blur * 0.5) - painted(along - blur * 0.5)) / blur;
  float paint = dashes * line(across, 1.85, 0.085, acrossSize)
    + line(across, -1.95, 0.1, acrossSize)
    + line(across, 5.55, 0.1, acrossSize) * 0.6;
  paint *= road * (0.8 + 0.4 * texel);
  albedo = mix(albedo, vec3(0.46), clamp(paint, 0.0, 1.0));
}

if (snowCover + frost > 0.0) {
  /* Tyres keep their tracks clear while the car moves. */
  float track = road * exp(-pow((abs(across) - 0.75) / 0.2, 2.0));
  float white = (1.0 - smoothstep(0.3, 0.75, patches + 0.5 * texel)) * (1.0 - 0.75 * track);
  float icing = max(snowCover * (0.15 + 0.75 * white), frost * 0.13 * white * (1.0 + texel));
  albedo = mix(albedo, vec3(0.2, 0.227, 0.262), icing);
}
`

/** The light it receives: the studio's pool around the car, the headlights, the small lamps. */
const LIGHT = /* glsl */ `
vec3 point = vec3(vGround.x, 0.0, vGround.y);
vec3 look = normalize(point - cameraPosition);
vec3 mirrored = reflect(look, vec3(0.0, 1.0, 0.0));
vec2 slope = (grain.gb - 0.5) * (1.0 - smear) * (1.0 - 0.8 * wetness);

vec3 tint = mix(vec3(0.76, 0.87, 1.0), vec3(1.0) + vec3(0.05, 0.0, -0.05) * warmth, 0.25 + 0.75 * daylight);
vec3 studio = tint * mix(0.42, 1.75, daylight) * power;
vec3 colour = albedo * studio * pool * (1.0 + dot(slope, vec2(-1.2, 1.6)));

/* A wet road mirrors the light above the car, except where the car itself, seen as an ellipsoid, stands in the way. */
if (wetness > 0.0) {
  vec3 start = (point - vec3(0.0, 0.62, 0.0)) / vec3(1.0, 0.85, 2.45);
  vec3 ray = mirrored / vec3(1.0, 0.85, 2.45);
  float nearest = max(0.0, -dot(start, ray) / dot(ray, ray));
  float open = smoothstep(0.7, 1.2, length(start + ray * nearest));
  float grazing = pow(1.0 - mirrored.y, 4.0);
  colour += studio * wetness * open * pool * (0.012 + 0.075 * grazing) * (1.0 + slope.y * 3.0);
}

if (lit) {
  vec3 lamps = lampOnGround(vec3(0.66, 0.82, -2.2), -1.0, glow[0], point, mirrored, albedo, wetness)
    + lampOnGround(vec3(-0.66, 0.82, -2.2), -1.0, glow[1], point, mirrored, albedo, wetness)
    + lampOnGround(vec3(0.7, 0.64, 2.1), 1.0, glow[2], point, mirrored, albedo, wetness)
    + lampOnGround(vec3(-0.7, 0.64, 2.1), 1.0, glow[3], point, mirrored, albedo, wetness);
  #if NUM_SPOT_LIGHTS > 0
    vec3 up = viewMatrix[1].xyz;
    IncidentLight beam;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
      getSpotLightInfo(spotLights[i], vSeen, beam);
      lamps += beam.color * max(0.0, dot(beam.direction, up)) * albedo * RECIPROCAL_PI;
    }
    #pragma unroll_loop_end
  #endif
  colour += lamps * dying * dying;
}
`

/** Light added to the page or the map behind. It hides them only as far as it is bright: never a dark patch. */
const OUTPUT = /* glsl */ `
gl_FragColor = vec4(colour, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
float edge = melt(vClip.xy / vClip.z);
float grit = (rand(gl_FragCoord.xy) - 0.5) / 255.0;
float solid = pool * min(1.0, 5.0 * gl_FragColor.g);
gl_FragColor = vec4(max(vec3(0.0), gl_FragColor.rgb + grit) * edge, solid * edge);
`

export function createGround(uniforms: WorldUniforms) {
  const asphalt = createAsphaltTexture()
  const surface = new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...uniforms, asphalt: { value: asphalt } },
    vertexShader,
    fragmentShader: `${PARAMETERS}\nvoid main() {\n${DARKNESS}\n${SURFACE}\n${LIGHT}\n${OUTPUT}\n}`,
    lights: true,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  })
  const floor = new Mesh(new PlaneGeometry(SIZE.width, SIZE.length).rotateX(-Math.PI / 2), surface)
  floor.renderOrder = -5

  const picture = createShadowTexture()
  const shade = new MeshBasicMaterial({ map: picture, color: '#000000', transparent: true, depthWrite: false })
  const shadow = new Mesh(new PlaneGeometry(SHADOW.width, SHADOW.length).rotateX(-Math.PI / 2), shade)
  shadow.position.y = 0.002
  shadow.renderOrder = -4

  const object = new Group()
  object.add(floor, shadow)
  return {
    object,
    dispose() {
      for (const item of [floor.geometry, surface, asphalt, shadow.geometry, shade, picture]) item.dispose()
    },
  }
}

/** Ground light of the small lamps. Headlights are real lights and belong to the car: the only spots this ground reacts to. */
export function writeGlow({ glow: { value } }: WorldUniforms, lamps: Readonly<SceneState['lamps']>) {
  const rear = Number(lamps.parking || lamps.lowBeam) * 0.3 + Number(lamps.brake) * 0.5 + Number(lamps.fogRear) * 0.4
  const back = Number(lamps.reverse) * 0.8
  const front = Number(lamps.parking || lamps.lowBeam) * 0.12 + Number(lamps.fogFront) * 0.5
  for (let i = 0; i < 4; i++) {
    const blink = Number(i % 2 ? lamps.indicatorRight : lamps.indicatorLeft)
    if (i < 2) value[i]!.set(rear + back + blink, rear * 0.03 + back * 0.95 + blink * 0.36, rear * 0.02 + back * 0.85 + blink * 0.02)
    else value[i]!.set(front + blink, front * 0.97 + blink * 0.36, front * 0.92 + blink * 0.02)
  }
}
