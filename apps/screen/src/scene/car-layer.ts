import { Group } from 'three'
import { createAnimator } from './car/animator'
import { createLighting } from './car/lighting'
import { loadModel } from './car/model'
import { createPlaceholder } from './car/placeholder'
import type { CarRig } from './car/rig'
import type { SceneLayer } from './state'

function animate(rig: CarRig) {
  const animator = createAnimator(rig)
  const lighting = createLighting(rig)
  return {
    root: rig.root,
    update(state: Parameters<SceneLayer['update']>[0], dt: number) {
      const moving = animator.update(state, dt)
      return lighting.update(animator.levels, state.daylight, dt) || moving
    },
    dispose() {
      lighting.dispose()
      rig.dispose()
    },
  }
}

/** The car itself. Starts with the one drawn in code, replaced by the real model as soon as it is loaded. */
export function createCarLayer(): SceneLayer {
  const object = new Group()
  let car = animate(createPlaceholder())
  object.add(car.root)

  const leaving = new AbortController()
  // Keeps the scene drawing until then: nothing else would show the model once it is there.
  let loading = true
  loadModel(leaving.signal)
    .then(rig => {
      if (!rig) return
      const next = animate(rig)
      if (leaving.signal.aborted) return next.dispose()
      object.remove(car.root)
      car.dispose()
      car = next
      object.add(car.root)
    })
    .catch((error: unknown) => {
      if (!leaving.signal.aborted) console.warn('The car model could not be loaded', error)
    })
    .finally(() => {
      loading = false
    })

  return {
    object,
    update: (state, dt) => car.update(state, dt) || loading,
    dispose() {
      leaving.abort()
      car.dispose()
    },
  }
}
