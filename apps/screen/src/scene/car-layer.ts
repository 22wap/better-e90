import { Group } from 'three'
import { createAnimator } from './car/animator'
import { createLighting } from './car/lighting'
import { loadModel } from './car/model'
import { createPlaceholder } from './car/placeholder'
import type { Badge, CarRig } from './car/rig'
import { createStudio } from './car/studio'
import type { SceneLayer } from './state'

function animate(rig: CarRig) {
  const animator = createAnimator(rig)
  const lighting = createLighting(rig)
  const studio = createStudio(rig.root)
  return {
    rig,
    update(state: Parameters<SceneLayer['update']>[0], dt: number) {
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

export type CarLayer = SceneLayer & { readonly badge: Badge; /** Body colour, as a CSS colour. */ paint(colour: string): void }

/** The car itself. Starts with the one drawn in code, replaced by the real model as soon as it is loaded. */
export function createCarLayer(): CarLayer {
  const object = new Group()
  let car = animate(createPlaceholder())
  object.add(car.rig.root)
  let body = ''
  const paint = () => car.rig.paint.forEach(material => material.color.set(body))

  const leaving = new AbortController()
  // Keeps the scene drawing until then: nothing else would show the model once it is there.
  let loading = true
  loadModel(leaving.signal)
    .then(rig => {
      if (!rig) return
      const next = animate(rig)
      if (leaving.signal.aborted) return next.dispose()
      object.remove(car.rig.root)
      car.dispose()
      car = next
      object.add(car.rig.root)
      paint()
    })
    .catch((error: unknown) => {
      if (!leaving.signal.aborted) console.warn('The car model could not be loaded', error)
    })
    .finally(() => {
      loading = false
    })

  return {
    object,
    get badge() {
      return car.rig.badge
    },
    paint(colour) {
      body = colour
      paint()
    },
    update: (state, dt) => car.update(state, dt) || loading,
    dispose() {
      leaving.abort()
      car.dispose()
    },
  }
}
