import { CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three'
import type { SceneState } from '../state'
import { DASH, DASH_PERIOD, ROAD_PERIOD } from './motion'
import { createAsphaltTexture, createShadowTexture, SHADOW } from './textures'
import { MELT, type WorldUniforms } from './uniforms'

const RADIUS = 70

const PARAMETERS = /* glsl */ `
uniform sampler2D asphalt;
uniform float speed, travel, road, bend, daylight, power, wet, snowCover, frost;
uniform vec3 glow[4];
varying vec2 vGround;
varying vec3 vClip;
${MELT}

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
  float pool = smoothstep(-0.2, 1.3, offset.z * facing) / (0.35 + dot(offset, offset) * dot(offset, offset) * 0.22);
  vec2 heading = mirrored.xz / max(0.001, length(mirrored.xz));
  float along = -dot(offset.xz, heading);
  float across = offset.x * heading.y - offset.z * heading.x;
  float rise = mirrored.y / max(0.001, length(mirrored.xz)) * along - lamp.y;
  float visible = smoothstep(0.0, 1.5, (cameraPosition.z - lamp.z) * facing) * smoothstep(0.0, 0.8, along);
  float reflection = visible * (exp(-across * across * 45.0 - rise * rise * 5.0) + 0.25 * exp(-across * across * 9.0 - rise * rise * 1.5));
  return colour * (albedo * pool * 7.0 + reflection * wetness * 0.55);
}
`

/** Replaces the plain colour of the material. */
const SURFACE = /* glsl */ `
float along = vGround.y + travel;
float across = vGround.x - bend * vGround.y * vGround.y;
float smear = smoothstep(3.0, 22.0, abs(speed));
float acrossSize = max(fwidth(vGround.x), 0.002);
/* Metres seen by the eye at once: a pixel at rest, a long trail at speed. It keeps every pattern from flickering. */
float blur = max(abs(speed) / 14.0, max(fwidth(vGround.y), 0.01));
vec3 grain = texture2D(asphalt, vec2(across, along) / 2.0).rgb;
float patches = blurred(vec2(across, along), vec2(11.0, ${(ROAD_PERIOD / 8).toFixed(1)}), vec2(acrossSize, blur)).a;
float streaks = blurred(vec2(across, along), vec2(1.6, ${(ROAD_PERIOD / 2).toFixed(1)}), vec2(acrossSize, blur)).r;
float texel = mix(grain.r, streaks, smear) - 0.5;

float wetness = wet * (1.0 - 0.55 * smoothstep(0.4, 0.75, patches));
vec3 albedo = vec3(0.044, 0.045, 0.047) * (1.0 + texel * 1.1 + (patches - 0.5) * 0.5) * (1.0 - 0.6 * wetness);

float dashes = (painted(along + blur * 0.5) - painted(along - blur * 0.5)) / blur;
float paint = dashes * line(across, 1.85, 0.085, acrossSize)
  + line(across, -1.95, 0.1, acrossSize)
  + line(across, 5.55, 0.1, acrossSize) * 0.6;
paint *= road * (0.8 + 0.4 * texel);
albedo = mix(albedo, vec3(0.46), clamp(paint, 0.0, 1.0));

/* Tyres keep their tracks clear while the car moves. */
float track = road * exp(-pow((abs(across) - 0.75) / 0.2, 2.0));
float white = (1.0 - smoothstep(0.3, 0.75, patches + 0.5 * texel)) * (1.0 - 0.75 * track);
float icing = max(snowCover * (0.15 + 0.75 * white), frost * 0.13 * white * (1.0 + texel));
albedo = mix(albedo, vec3(0.33, 0.385, 0.455), icing);

vec2 reach = mix(vec2(7.5, 9.0), vec2(15.0, 62.0), road);
float fade = 1.0 - smoothstep(0.22, 1.0, length(vec2(across, vGround.y) / reach));
diffuseColor = vec4(albedo, fade * melt(vClip.xy / vClip.z));
`

const ROUGHNESS = /* glsl */ `
float roughnessFactor = mix(mix(0.93, 0.2, wetness), 0.75, icing);
`

const NORMAL = /* glsl */ `
vec2 slope = (grain.gb - 0.5) * mix(0.9, 0.12, wetness) * (1.0 - smear);
normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz);
`

const LAMPS = /* glsl */ `
vec3 point = vec3(vGround.x, 0.0, vGround.y);
vec3 mirrored = reflect(normalize(point - cameraPosition), vec3(0.0, 1.0, 0.0));
totalEmissiveRadiance += lampOnGround(vec3(0.66, 0.82, -2.2), -1.0, glow[0], point, mirrored, albedo, wetness)
  + lampOnGround(vec3(-0.66, 0.82, -2.2), -1.0, glow[1], point, mirrored, albedo, wetness)
  + lampOnGround(vec3(0.7, 0.64, 2.1), 1.0, glow[2], point, mirrored, albedo, wetness)
  + lampOnGround(vec3(-0.7, 0.64, 2.1), 1.0, glow[3], point, mirrored, albedo, wetness);
totalEmissiveRadiance += paint * vec3(0.016, 0.017, 0.018) * power;
`

/** The car hides the studio from the wet ground: seen as an ellipsoid, it leaves its dark reflection. */
const REFLECTED_CAR = /* glsl */ `
vec3 start = (point - vec3(0.0, 0.62, 0.0)) / vec3(1.0, 0.85, 2.45);
vec3 ray = mirrored / vec3(1.0, 0.85, 2.45);
float nearest = max(0.0, -dot(start, ray) / dot(ray, ray));
reflectedLight.indirectSpecular *= mix(1.0, 0.45, wetness) * smoothstep(0.7, 1.15, length(start + ray * nearest));
`

export function createGround(uniforms: WorldUniforms) {
  const asphalt = createAsphaltTexture()
  const surface = new MeshStandardMaterial({ transparent: true, depthWrite: false, dithering: true })
  surface.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { asphalt: { value: asphalt } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nvarying vec3 vClip;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = position.xz;\nvClip = gl_Position.xyw;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARAMETERS}`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', ROUGHNESS)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', LAMPS)
      .replace('#include <aomap_fragment>', REFLECTED_CAR)
  }
  const floor = new Mesh(new CircleGeometry(RADIUS, 48).rotateX(-Math.PI / 2), surface)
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

/** Ground light of the small lamps. Headlights are real lights and belong to the car. */
export function writeGlow({ glow: { value } }: WorldUniforms, lamps: Readonly<SceneState['lamps']>) {
  const rear = Number(lamps.parking || lamps.lowBeam) * 0.22 + Number(lamps.brake) * 0.9 + Number(lamps.fogRear) * 0.7
  const back = Number(lamps.reverse) * 0.8
  const front = Number(lamps.parking || lamps.lowBeam) * 0.12 + Number(lamps.fogFront) * 0.5
  for (let i = 0; i < 4; i++) {
    const blink = Number(i % 2 ? lamps.indicatorRight : lamps.indicatorLeft)
    if (i < 2) value[i]!.set(rear + back + blink, rear * 0.03 + back * 0.95 + blink * 0.36, rear * 0.02 + back * 0.85 + blink * 0.02)
    else value[i]!.set(front + blink, front * 0.97 + blink * 0.36, front * 0.92 + blink * 0.02)
  }
}
