import { Color, DirectionalLight, Group, HemisphereLight, type Scene } from 'three'
import type { SceneLayer } from './state'
import { createBackdrop } from './world/backdrop'
import { createGround, writeGlow } from './world/ground'
import { advance, createMotion, mix } from './world/motion'
import { createFall, createSplashes } from './world/precipitation'
import { createStreaks } from './world/streaks'
import { createEnvironmentTexture } from './world/textures'
import { createWorldUniforms, writeMotion } from './world/uniforms'

const COLD = new Color('#dbe7ff')
const NEUTRAL = new Color('#ffffff')
const WARM = new Color('#ffeedb')

/** Road, weather and light around the car. Also gives the scene the environment the car's paint reflects. */
export function createWorldLayer(): SceneLayer {
  const motion = createMotion()
  const uniforms = createWorldUniforms()
  const backdrop = createBackdrop(uniforms)
  const ground = createGround(uniforms)
  const streaks = createStreaks(uniforms)
  const fall = createFall(uniforms)
  const splashes = createSplashes(uniforms)
  const environment = createEnvironmentTexture()

  const ambient = new HemisphereLight('#ffffff', '#2a2c30')
  const key = new DirectionalLight()
  key.position.set(3, 7, -4)

  const object = new Group()
  object.add(ambient, key, backdrop.object, ground.object, streaks.object, fall.object, splashes.object)

  let scene: Scene | null = null
  object.addEventListener('added', () => {
    scene = object.parent as Scene
    scene.environment = environment
  })

  return {
    object,
    update(state, dt) {
      const moving = advance(motion, state, dt)
      writeMotion(uniforms, motion)
      writeGlow(uniforms, state.lamps)
      ambient.intensity = mix(0.22, 2.2, motion.daylight) * motion.power
      key.intensity = mix(0.12, 2.4, motion.daylight) * motion.power
      if (scene) scene.environmentIntensity = mix(0.16, 1, motion.daylight) * motion.power
      key.color.lerpColors(NEUTRAL, motion.warmth < 0 ? COLD : WARM, Math.abs(motion.warmth))
      ambient.color.copy(key.color)
      streaks.object.visible = motion.rush > 0
      fall.object.visible = motion.rain > 0
      splashes.object.visible = motion.rain > 0 && motion.snow < 1
      return moving
    },
    dispose() {
      if (scene?.environment === environment) scene.environment = null
      for (const part of [backdrop, ground, streaks, fall, splashes, environment, ambient, key]) part.dispose()
    },
  }
}
