import { createAnimator } from './car/animator'
import { createLighting } from './car/lighting'
import { loadModel } from './car/model'
import { createPlaceholder } from './car/placeholder'
import type { Badge } from './car/rig'
import { createStudio } from './car/studio'
import type { SceneLayer } from './state'

export type CarLayer = SceneLayer & { readonly badge: Badge; /** Body colour, as a CSS colour. */ paint(colour: string): void }

/** The car itself: the real model when there is one, otherwise the one drawn in code. */
export async function createCarLayer(signal: AbortSignal): Promise<CarLayer> {
  const model = await loadModel(signal).catch((error: unknown) => {
    if (!signal.aborted) console.warn('The car model could not be loaded', error)
    return null
  })
  const rig = model ?? (await createPlaceholder())
  const animator = createAnimator(rig)
  const lighting = createLighting(rig)
  const studio = createStudio(rig.root)
  return {
    object: rig.root,
    badge: rig.badge,
    paint: colour => rig.paint.forEach(material => material.color.set(colour)),
    update(state, dt) {
      const moving = animator.update(state, dt)
      const lit = lighting.update(animator.levels, state.daylight, dt)
      return studio.update(state, dt) || lit || moving
    },
    dispose() {
      lighting.dispose()
      studio.dispose()
      rig.dispose()
    },
  }
}
