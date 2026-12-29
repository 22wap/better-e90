import {
  Color,
  CustomBlending,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  ShaderMaterial,
  SpotLight,
  type Vector3,
} from 'three'
import type { Lamp } from '../state'
import type { CarRig } from './rig'

type Look = { size: number; color: string }

const looks: Record<Lamp, { front: Look; rear: Look }> = {
  parking: { front: { size: 0.16, color: '#fff0da' }, rear: { size: 0.2, color: '#ff1a0c' } },
  lowBeam: both(0.5, '#ffe9cc'),
  highBeam: both(0.6, '#e6eeff'),
  fogFront: both(0.26, '#ffedc8'),
  fogRear: both(0.3, '#ff1408'),
  brake: both(0.36, '#ff1408'),
  reverse: both(0.24, '#ffffff'),
  indicatorLeft: both(0.26, '#ff7a00'),
  indicatorRight: both(0.26, '#ff7a00'),
}

function both(size: number, color: string) {
  return { front: { size, color }, rear: { size, color } }
}

/** Beams of one headlamp, in candelas. */
const BEAM = { low: 90, high: 200, reach: 40 }
/** Metres in front of the car where the low beam points. */
const NEAR = 6

const vertexShader = /* glsl */ `
  attribute vec3 centre;
  attribute vec3 facing;
  attribute vec3 tint;
  attribute float size;
  attribute float level;
  varying vec2 spot;
  varying vec3 light;
  void main() {
    vec4 seen = modelViewMatrix * vec4(centre, 1.0);
    float turned = dot(normalize(normalMatrix * facing), normalize(-seen.xyz));
    light = tint * level * smoothstep(0.0, 0.75, turned);
    spot = position.xy;
    seen.xyz += normalize(-seen.xyz) * 0.25;
    seen.xy += position.xy * size;
    gl_Position = light == vec3(0.0) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * seen;
  }
`
const fragmentShader = /* glsl */ `
  varying vec2 spot;
  varying vec3 light;
  void main() {
    float near = max(0.0, 1.0 - length(spot));
    gl_FragColor = vec4(light * (0.12 * near * near * near + 0.5 * pow(near, 9.0)), 0.0);
    #include <colorspace_fragment>
  }
`

/** What the lamps do around the car: a halo per lamp in one draw call, and the only two real lights, for the beams. */
export function createLighting(rig: CarRig) {
  const object = new Group()

  const count = rig.glows.length
  const level = new InstancedBufferAttribute(new Float32Array(count), 1)
  const color = new Color()
  const look = rig.glows.map(({ lamp, direction }) => looks[lamp][direction.z > 0 ? 'front' : 'rear'])
  const spread = (values: number[], size: number) => new InstancedBufferAttribute(Float32Array.from(values), size)
  const quad = new InstancedBufferGeometry()
  quad.instanceCount = count
  quad.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  quad.setIndex([0, 1, 2, 0, 2, 3])
  quad.setAttribute(
    'centre',
    spread(
      rig.glows.flatMap(glow => glow.position.toArray()),
      3,
    ),
  )
  quad.setAttribute(
    'facing',
    spread(
      rig.glows.flatMap(glow => glow.direction.toArray()),
      3,
    ),
  )
  quad.setAttribute(
    'tint',
    spread(
      look.flatMap(({ color: value }) => color.set(value).toArray()),
      3,
    ),
  )
  quad.setAttribute(
    'size',
    spread(
      look.map(({ size }) => size),
      1,
    ),
  )
  quad.setAttribute('level', level)
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  })
  const halos = new Mesh(quad, material)
  halos.frustumCulled = false
  halos.renderOrder = 2
  object.add(halos)

  // Always present, even at zero: adding a light later would recompile every shader while driving.
  const beams = [rig.headlamps.left, rig.headlamps.right].map((from: Vector3) => {
    const beam = new SpotLight('#fff0dc', 0, BEAM.reach, 0.62, 0.95, 1.4)
    beam.position.copy(from)
    beam.position.z += 0.1
    beam.target.position.set(from.x * 1.7, 0, from.z + NEAR)
    object.add(beam, beam.target)
    return beam
  })
  rig.body.add(object)

  let night = 0
  return {
    update(levels: Readonly<Record<Lamp, number>>, daylight: number, dt: number): boolean {
      const goal = 1 - daylight
      night += (goal - night) * (1 - Math.exp(-3 * dt))
      if (Math.abs(goal - night) < 0.004) night = goal
      halos.visible = false
      for (let i = 0; i < count; i++) {
        const value = Math.fround(levels[rig.glows[i]!.lamp] * (0.18 + 0.82 * night))
        if (value > 0) halos.visible = true
        if (level.array[i] === value) continue
        level.array[i] = value
        level.needsUpdate = true
      }
      const intensity = levels.lowBeam * BEAM.low + levels.highBeam * BEAM.high
      for (const beam of beams) {
        beam.intensity = intensity
        beam.target.position.z = beam.position.z + NEAR + 10 * levels.highBeam
      }
      return night !== goal
    },
    dispose() {
      object.removeFromParent()
      beams.forEach(beam => beam.dispose())
      quad.dispose()
      material.dispose()
    },
  }
}
