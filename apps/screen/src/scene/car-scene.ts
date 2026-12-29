import { ACESFilmicToneMapping, MathUtils, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { LOGO_RADIUS } from '../stage/boot'
import type { Layout } from '../stage/layouts'
import { createCarLayer } from './car-layer'
import type { SceneState } from './state'
import { createWorldLayer } from './world-layer'

/** A dropped frame must not make the car jump. */
const MAX_DT = 0.1
const WIDTH = 1920
const HEIGHT = 720
const FIELD_OF_VIEW = 32
/** Pixels covered by one metre seen from one metre. */
const FOCAL = HEIGHT / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2))
const MIDDLE = new Vector3(0, 0.62, 0)
const DISTANCE = 7.4
const ELEVATION = { min: 0.05, max: 1.2 }
/** How long the camera stays where a finger left it. */
const PATIENCE_MS = 8000
/** Per second, when it glides back. */
const RETURN_RATE = 2.2

/** Owns the renderer and the camera. Draws only while something moves and shows: the head unit's GPU is a small one. */
export function createCarScene(canvas: HTMLCanvasElement, onReady: () => void) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(WIDTH, HEIGHT, false)
  renderer.toneMapping = ACESFilmicToneMapping

  const scene = new Scene()
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, WIDTH / HEIGHT, 0.1, 200)
  const world = createWorldLayer()
  const car = createCarLayer()
  const layers = [world, car]
  layers.forEach(layer => scene.add(layer.object))

  const target = new Vector3()
  /** What a finger added to the angles of the stage. */
  const turned = { azimuth: 0, elevation: 0 }
  let returning = false
  let patience = 0
  let layout: Readonly<Layout>
  let state: SceneState
  let resting = false
  let ready = false
  let frame = 0
  let last = 0

  function glideBack(dt: number) {
    if (!returning) return false
    const left = Math.exp(-RETURN_RATE * dt)
    turned.azimuth *= left
    turned.elevation *= left
    if (Math.abs(turned.azimuth) + Math.abs(turned.elevation) < 0.001) {
      turned.azimuth = turned.elevation = 0
      returning = false
    }
    return true
  }

  /** The stage says where the car stands on the screen; `badge` takes the camera from there to right in front of the badge. */
  function aim() {
    const { badge } = layout
    const { position, facing, radius } = car.badge
    const azimuth = (layout.azimuth + turned.azimuth) * (1 - badge)
    const free = MathUtils.clamp(layout.elevation + turned.elevation, ELEVATION.min, ELEVATION.max)
    const elevation = MathUtils.lerp(free, Math.asin(facing.y), badge)
    // Even steps in ratio, not in metres: the car seems to leave at a steady pace.
    const near = (FOCAL * radius) / LOGO_RADIUS
    const distance = DISTANCE ** (1 - badge) * near ** badge
    // Looks away from the badge only as fast as it leaves it, or the badge would grow at first.
    target.lerpVectors(position, MIDDLE, (distance - near) / (DISTANCE - near))
    const flat = Math.cos(elevation) * distance
    camera.position.set(target.x + Math.sin(azimuth) * flat, target.y + Math.sin(elevation) * distance, target.z - Math.cos(azimuth) * flat)
    camera.lookAt(target)
    camera.zoom = MathUtils.lerp(layout.carScale, 1, badge)
    camera.setViewOffset(WIDTH, HEIGHT, WIDTH / 2 - layout.carX, HEIGHT / 2 - layout.carY, WIDTH, HEIGHT)
  }

  function draw(now: number) {
    frame = 0
    const dt = Math.min(MAX_DT, last ? (now - last) / 1000 : 0)
    let moving = glideBack(dt)
    for (const layer of layers) moving = layer.update(state, dt) || moving
    aim()
    renderer.render(scene, camera)
    canvas.style.opacity = String(layout.carOpacity)
    last = moving ? now : 0
    if (moving) wake()
  }

  function wake() {
    if (ready && !resting && layout.carOpacity > 0) frame ||= requestAnimationFrame(draw)
  }

  /** Back to the place of the stage, the short way round. */
  function recentre() {
    clearTimeout(patience)
    turned.azimuth = Math.atan2(Math.sin(turned.azimuth), Math.cos(turned.azimuth))
    returning = true
    wake()
  }

  return {
    /** Prepares every shader, even of what does not show yet, then a first picture: nothing will stutter once the car is there. */
    async start(first: SceneState, place: Readonly<Layout>) {
      state = first
      layout = place
      for (const layer of layers) layer.update(state, 0)
      aim()
      await renderer.compileAsync(scene, camera)
      renderer.render(scene, camera)
      ready = true
      wake()
      onReady()
    },
    set(next: SceneState) {
      state = next
      wake()
    },
    place(next: Readonly<Layout>) {
      layout = next
      if (next.carOpacity === 0) canvas.style.opacity = '0'
      wake()
    },
    /** While something hides the car. */
    rest(hidden: boolean) {
      resting = hidden
      if (hidden) {
        cancelAnimationFrame(frame)
        frame = 0
        last = 0
      } else wake()
    },
    paint(colour: string) {
      car.paint(colour)
      wake()
    },
    /** Turns around the car, in radians. */
    turn(azimuth: number, elevation: number) {
      clearTimeout(patience)
      returning = false
      turned.azimuth += azimuth
      turned.elevation = MathUtils.clamp(turned.elevation + elevation, ELEVATION.min - layout.elevation, ELEVATION.max - layout.elevation)
      wake()
    },
    /** The finger is gone: after a while, the camera goes back. */
    release() {
      clearTimeout(patience)
      patience = window.setTimeout(recentre, PATIENCE_MS)
    },
    recentre,
    dispose() {
      clearTimeout(patience)
      cancelAnimationFrame(frame)
      layers.forEach(layer => layer.dispose())
      renderer.dispose()
    },
  }
}
