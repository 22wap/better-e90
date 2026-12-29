import { ACESFilmicToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { createCarLayer } from './car-layer'
import type { SceneState } from './state'
import { createWorldLayer } from './world-layer'

/** A dropped frame must not make the car jump. */
const MAX_DT = 0.1
const LOOK_AT = new Vector3(0, 0.62, 0)
const DISTANCE = 7.4
const HEIGHT = { min: 0.1, max: 1.35 }

/** Owns the renderer and the camera. Draws only while something moves: the head unit's GPU is a small one. */
export function createCarScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.toneMapping = ACESFilmicToneMapping

  const scene = new Scene()
  const camera = new PerspectiveCamera(32, 1, 0.1, 200)
  const layers = [createWorldLayer(), createCarLayer()]
  layers.forEach(layer => scene.add(layer.object))

  /** Radians around the car (0 = seen from behind) and above the ground. */
  const orbit = { azimuth: 0.6, elevation: 0.22 }
  let state: SceneState | null = null
  let frame = 0
  let last = 0

  function draw(now: number) {
    frame = 0
    if (!state) return
    const dt = Math.min(MAX_DT, last ? (now - last) / 1000 : 0)
    const current = state
    const moving = layers.map(layer => layer.update(current, dt)).some(Boolean)
    const flat = Math.cos(orbit.elevation) * DISTANCE
    camera.position.set(Math.sin(orbit.azimuth) * flat, LOOK_AT.y + Math.sin(orbit.elevation) * DISTANCE, -Math.cos(orbit.azimuth) * flat)
    camera.lookAt(LOOK_AT)
    renderer.render(scene, camera)
    last = moving ? now : 0
    if (moving) wake()
  }

  function wake() {
    frame ||= requestAnimationFrame(draw)
  }

  return {
    set(next: SceneState) {
      state = next
      wake()
    },
    resize(width: number, height: number) {
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      wake()
    },
    /** Turns around the car, in radians. */
    turn(azimuth: number, elevation: number) {
      orbit.azimuth += azimuth
      orbit.elevation = Math.min(HEIGHT.max, Math.max(HEIGHT.min, orbit.elevation + elevation))
      wake()
    },
    get stats() {
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, drawing: frame !== 0 }
    },
    dispose() {
      cancelAnimationFrame(frame)
      layers.forEach(layer => layer.dispose())
      renderer.dispose()
    },
  }
}
