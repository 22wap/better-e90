import { ACESFilmicToneMapping, MathUtils, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { LOGO_RADIUS } from '../stage/boot'
import { layouts, type Layout } from '../stage/layouts'
import { createCarLayer, type CarLayer } from './car-layer'
import { pause } from './pause'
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
/** Out of sight for this long, the car gives back the memory of its pictures, the largest part by far. The rest is kept: it is slow to rebuild. */
const RELEASE_MS = 10_000

/** Owns the renderer and the camera. Draws only while something moves and shows: the head unit's GPU is a small one. */
export function createCarScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  renderer.setPixelRatio(1)
  renderer.setSize(WIDTH, HEIGHT, false)
  renderer.toneMapping = ACESFilmicToneMapping

  const scene = new Scene()
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, WIDTH / HEIGHT, 0.1, 200)
  const world = createWorldLayer()
  scene.add(world.object)
  let car: CarLayer
  const leaving = new AbortController()

  const target = new Vector3()
  /** What a finger added to the angles of the stage. */
  const turned = { azimuth: 0, elevation: 0 }
  let returning = false
  let patience = 0
  let layout: Readonly<Layout>
  let state: SceneState
  let colour = ''
  let plate = ''
  let resting = false
  let ready = false
  let visible = false
  let releasing = 0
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
    const gliding = glideBack(dt)
    const flowing = world.update(state, dt)
    const moving = car.update(state, dt) || flowing || gliding
    if (canvas.width !== WIDTH) renderer.setSize(WIDTH, HEIGHT, false)
    aim()
    renderer.render(scene, camera)
    canvas.style.opacity = String(layout.carOpacity)
    canvas.style.visibility = 'visible'
    last = moving ? now : 0
    if (moving) wake()
  }

  function wake() {
    if (visible) frame ||= requestAnimationFrame(draw)
  }

  function hide() {
    cancelAnimationFrame(frame)
    frame = 0
    last = 0
    // Even fully transparent, a picture of this size would still be blended over the map.
    canvas.style.visibility = 'hidden'
    releasing = window.setTimeout(() => renderer.setSize(1, 1, false), RELEASE_MS)
  }

  /** To call when what decides whether the car can be seen has changed. */
  function look() {
    const now = ready && !resting && layout.carOpacity > 0
    if (now !== visible) {
      visible = now
      clearTimeout(releasing)
      if (!visible) hide()
    }
    wake()
  }

  /** The graphics card works behind the back of the page: waits until it has drawn everything it was asked. */
  async function drawn() {
    const gl = renderer.getContext() as WebGL2RenderingContext
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    while (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) await pause()
    gl.deleteSync(fence)
  }

  /** Back to the place of the stage, the short way round. */
  function recentre() {
    clearTimeout(patience)
    turned.azimuth = Math.atan2(Math.sin(turned.azimuth), Math.cos(turned.azimuth))
    returning = true
    wake()
  }

  // The memory of the graphics card is lost now and then, when the system runs short: three.js sends everything again, at the next picture.
  canvas.addEventListener('webglcontextrestored', wake)

  return {
    /** Builds the car and prepares every shader, even of what does not show yet: nothing will stutter once the car is there. */
    async start(first: SceneState, place: Readonly<Layout>) {
      state = first
      layout = place
      const built = await createCarLayer(leaving.signal)
      if (leaving.signal.aborted) return built.dispose()
      car = built
      scene.add(car.object)
      await pause()
      await renderer.compileAsync(scene, camera)
      await pause()
      // Before the first update, rain, halos and the rest are not hidden yet: this picture, never seen, sends all of it to the graphics card.
      const now = layout
      layout = layouts.showroom
      aim()
      renderer.render(scene, camera)
      layout = now
      await drawn()
      if (leaving.signal.aborted) return car.dispose()
      car.paint(colour)
      car.writePlate(plate)
      ready = true
      hide()
      look()
    },
    set(next: SceneState) {
      state = next
      wake()
    },
    place(next: Readonly<Layout>) {
      layout = next
      look()
    },
    /** While something hides the car. */
    rest(hidden: boolean) {
      resting = hidden
      look()
    },
    paint(next: string) {
      colour = next
      if (!ready) return
      car.paint(colour)
      wake()
    },
    writePlate(next: string) {
      plate = next
      if (!ready) return
      car.writePlate(plate)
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
      leaving.abort()
      clearTimeout(patience)
      clearTimeout(releasing)
      cancelAnimationFrame(frame)
      visible = false
      world.dispose()
      if (ready) car.dispose()
      renderer.dispose()
    },
  }
}
