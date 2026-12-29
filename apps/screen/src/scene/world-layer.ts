import { Group } from 'three'
import type { SceneLayer } from './state'
import { createGround, writeGlow } from './world/ground'
import { advance, createMotion } from './world/motion'
import { createFall, createSplashes } from './world/precipitation'
import { createStreaks } from './world/streaks'
import { createWorldUniforms, writeMotion } from './world/uniforms'

/** Road and weather in the pool of light around the car. The room beyond is black, and transparent. */
export function createWorldLayer(): SceneLayer {
  const motion = createMotion()
  const uniforms = createWorldUniforms()
  const ground = createGround(uniforms)
  const streaks = createStreaks(uniforms)
  const fall = createFall(uniforms)
  const splashes = createSplashes(uniforms)

  const object = new Group()
  object.add(ground.object, streaks.object, fall.object, splashes.object)

  return {
    object,
    update(state, dt) {
      const moving = advance(motion, state, dt)
      writeMotion(uniforms, motion)
      writeGlow(uniforms, state.lamps)
      streaks.object.visible = motion.rush > 0
      fall.object.visible = motion.rain > 0
      splashes.object.visible = motion.rain > 0 && motion.snow < 1
      return moving
    },
    dispose() {
      for (const part of [ground, streaks, fall, splashes]) part.dispose()
    },
  }
}
