import {
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  MeshStandardMaterial,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three'
import type { Lamp } from '../../state'
import { createWheelBlurMaterial } from '../wheel-blur'
import { createRoundelTexture } from './roundel-texture'

/**
 * Colour, roughness, metalness, and how much of the sky reaches the part.
 * Everything opaque but the paint shares one material, hence one draw call per moving part.
 */
const tints = {
  void: ['#000000', 1, 0, 0],
  plastic: ['#0d0e10', 0.62, 0, 0.2],
  gloss: ['#040505', 0.18, 0, 0.3],
  rubber: ['#0b0b0c', 0.85, 0, 0.2],
  chrome: ['#c3c6ca', 0.16, 1, 0.7],
  satin: ['#9b9ea3', 0.34, 1, 0.8],
  alloy: ['#8d9196', 0.3, 1, 0.7],
  alloyDark: ['#3c3e42', 0.45, 1, 0.5],
  steel: ['#77797c', 0.42, 1, 0.5],
  redLens: ['#420306', 0.16, 1, 0.8],
  blue: ['#1f6fb8', 0.25, 0, 0.6],
  white: ['#e8e8e6', 0.25, 0, 0.6],
  dash: ['#1c1d20', 0.9, 0, 0.25],
  cloth: ['#2a2b2f', 1, 0, 0.3],
  leather: ['#34353a', 0.7, 0, 0.3],
  carpet: ['#17181a', 1, 0, 0.25],
  lining: ['#6b6a66', 1, 0, 0.2],
  trim: ['#6a6c70', 0.4, 0.8, 0.35],
} as const satisfies Record<string, readonly [string, number, number, number]>

export type Tint = keyof typeof tints
const names = Object.keys(tints) as Tint[]

/** Rows of the palette: v = 0.25 is dark, v = 0.75 is fully lit by the cabin lamp. */
function palette(texel: (tint: (typeof tints)[Tint], lit: boolean) => [number, number, number], color: boolean) {
  const data = new Uint8Array(
    [false, true].flatMap(lit => names.flatMap(name => [...texel(tints[name], lit).map(v => Math.round(v * 255)), 255])),
  )
  const texture = new DataTexture(data, names.length, 2)
  texture.magFilter = color ? LinearFilter : NearestFilter
  if (color) texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

const srgb = (hex: string): [number, number, number] => {
  const { r, g, b } = new Color(hex).convertLinearToSRGB()
  return [r, g, b]
}

const lampLooks: Record<Lamp, { off: string; on: string }> = {
  parking: { off: '#5e070d', on: '#ff0a05' },
  lowBeam: { off: '#b9c0c8', on: '#fff1dc' },
  highBeam: { off: '#b9c0c8', on: '#eef3ff' },
  fogFront: { off: '#a9afb6', on: '#fff0d0' },
  fogRear: { off: '#4c0508', on: '#ff0804' },
  brake: { off: '#4c0508', on: '#ff0804' },
  reverse: { off: '#5f6267', on: '#ffffff' },
  indicatorLeft: { off: '#5e4936', on: '#ff6400' },
  indicatorRight: { off: '#5e4936', on: '#ff6400' },
}

export function createMaterials() {
  const map = palette(([color]) => srgb(color), true)
  const surfaceMap = palette(([, roughness, metalness, open]) => [open, roughness, metalness], false)
  const glowMap = palette(([color], lit) => (lit ? srgb(color) : [0, 0, 0]), true)
  const shared = { map, roughnessMap: surfaceMap, metalnessMap: surfaceMap, aoMap: surfaceMap, roughness: 1, metalness: 1 }

  const lamp = ({ off, on }: { off: string; on: string }) =>
    new MeshStandardMaterial({ color: off, emissive: on, emissiveIntensity: 0, roughness: 0.25, metalness: 1 })
  const lamps = Object.fromEntries(Object.entries(lampLooks).map(([name, look]) => [name, lamp(look)])) as Record<
    Lamp,
    MeshStandardMaterial
  >

  const glass = new MeshStandardMaterial({
    color: '#000000',
    roughness: 0.04,
    metalness: 0,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  })
  // Seen from inside, the panes would otherwise mirror the whole sky instead of the dark cabin.
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight *= gl_FrontFacing ? 0.6 : 0.05;\n#include <opaque_fragment>',
    )
  }

  const roundel = createRoundelTexture()
  const materials = {
    paint: new MeshStandardMaterial({ color: '#414449', metalness: 0.94, roughness: 0.27 }),
    parts: new MeshStandardMaterial(shared),
    interior: new MeshStandardMaterial({ ...shared, emissive: '#ffe2b8', emissiveMap: glowMap, emissiveIntensity: 0, side: DoubleSide }),
    /** Reflections stay at full strength however clear the glass is; the vertex alpha says how dark it is. */
    glass,
    /** Glows a little, so that it still reads at night and answers the flat logo of the start. */
    badge: new MeshStandardMaterial({ map: roundel, emissiveMap: roundel, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.8 }),
    wheelBlur: createWheelBlurMaterial(),
    /** Front rings: same switch as the tail lamps, another colour. */
    ring: lamp({ off: '#c9ced4', on: '#fff3df' }),
  }

  return {
    ...materials,
    lamps,
    dispose() {
      for (const item of [map, surfaceMap, glowMap, roundel, ...Object.values(materials), ...Object.values(lamps)]) item.dispose()
    },
  }
}

export type Materials = ReturnType<typeof createMaterials>

export function tinted(geometry: BufferGeometry, tint: Tint): BufferGeometry {
  const u = (names.indexOf(tint) + 0.5) / names.length
  const uv = new Float32Array(geometry.getAttribute('position').count * 2)
  for (let i = 0; i < uv.length; i += 2) {
    uv[i] = u
    uv[i + 1] = 0.25
  }
  return geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
}

export function glazed(geometry: BufferGeometry, darkness: number): BufferGeometry {
  const color = new Float32Array(geometry.getAttribute('position').count * 4)
  for (let i = 3; i < color.length; i += 4) color[i] = darkness
  return geometry.setAttribute('color', new Float32BufferAttribute(color, 4))
}
