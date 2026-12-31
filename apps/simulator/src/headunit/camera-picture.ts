import { CAR, type Marking, type Obstacle, type Point, type Pose } from '../engine/surroundings'
import { facesOf, type Face } from './camera-shapes'
import { levelFor, randomFrom, rough, sizeOf, TEXELS } from './camera-texture'
import { JpegEncoder } from './jpeg'

/** What stands before the camera, and how it is lit. */
export type View = {
  pose: Pose
  obstacles: readonly Obstacle[]
  markings: readonly Marking[]
  night: boolean
  /** The reversing lamps. */
  lit: boolean
}

const WIDTH = 640
const HEIGHT = 360
const PIXELS = WIDTH * HEIGHT
const QUALITY = 74

/** On the rear bumper, in the middle: the pose the screen takes by default. */
const UP = 0.9
const TILT = (35 * Math.PI) / 180
const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)
/** Pixels: 120° from side to side. */
const FOCAL = WIDTH / 2 / Math.tan(Math.PI / 3)
const NEAR = 0.05

/** Directions of a pixel: to the right and down, for one metre straight out of the lens. */
const RIGHT = Float32Array.from({ length: WIDTH }, (_, col) => (col + 0.5 - WIDTH / 2) / FOCAL)
const DOWN = Float32Array.from({ length: HEIGHT }, (_, row) => (row + 0.5 - HEIGHT / 2) / FOCAL)
/** First row of ground, under the horizon. */
const HORIZON = Math.ceil(HEIGHT / 2 - FOCAL * Math.tan(TILT))
/** Metres. Further than that, the ground melts into the distance. */
const FAR = 26
/** Metres. Paint on the ground, across. */
const LINE = 0.1
/** Metres. How far an obstacle darkens the ground around it. */
const SHADE = 0.9

type Light = { ambient: readonly [number, number, number]; lamp: number; gain: number; grain: number; far: readonly [number, number, number] }
const DAY: Light = { ambient: [1, 1, 1], lamp: 0, gain: 3.1, grain: 5, far: [0.2, 0.21, 0.19] }
/** The eye of the camera opens at night: brighter, and grainy. */
const DUSK: Light = { ambient: [0.028, 0.034, 0.05], lamp: 1, gain: 6, grain: 10, far: [0.005, 0.0065, 0.0095] }
const LAMP_COLOUR = [1, 0.93, 0.8] as const

/** From light to the bytes of the picture, which never shows a full black: the lens is cheap, and a little dirty. */
const TONES = 4096
const TONE_RANGE = 4
const tone = Float32Array.from({ length: TONES }, (_, i) => 6 + 249 * (1 - Math.exp(-(i / TONES) * TONE_RANGE)) ** (1 / 2.1))

/** What the reversing lamps send in the direction of each pixel, at one metre: two beams, wide, towards the ground. */
const beam = new Float32Array(PIXELS)
/** Darker in the corners. */
const vignette = new Float32Array(PIXELS)
/** How much of the car's own bumper is there. */
const bumper = new Float32Array(PIXELS)
for (let row = 0, p = 0; row < HEIGHT; row++) {
  for (let col = 0; col < WIDTH; col++, p++) {
    const right = RIGHT[col]!
    const down = DOWN[row]!
    const length = Math.sqrt(1 + right * right + down * down)
    const aside = Math.atan(right / (COS - down * SIN))
    const under = Math.asin((SIN + down * COS) / length)
    const lobe = (centre: number) => Math.exp(-(((aside - centre) / 0.75) ** 2))
    beam[p] = ((lobe(-0.45) + lobe(0.45)) * Math.exp(-(((under - 0.35) / 0.55) ** 2)) + 0.05) / length ** 3
    const corner = (right * right + down * down) / 4
    vignette[p] = 1 / (1 + corner * 0.75)
    const edge = HEIGHT - 17 + 13 * (col / (WIDTH / 2) - 1) ** 2
    bumper[p] = Math.min(1, Math.max(0, (row - edge) / 2.5))
  }
}

/** Grain of the sensor, longer than a picture so that each one starts elsewhere. */
const grain = (() => {
  const random = randomFrom(7)
  return Float32Array.from({ length: PIXELS + 65536 }, () => random() + random() + random() - 1.5)
})()

/** All that stands far around, unrolled: a turn from side to side, and from the horizon to what the lens sees highest. */
const AROUND = 4096
const ABOVE = 64
const skyCol = new Uint16Array(HORIZON * WIDTH)
const skyRow = new Uint8Array(HORIZON * WIDTH)
const HIGHEST = Math.atan(-(SIN + DOWN[0]! * COS) / (COS - DOWN[0]! * SIN))
for (let row = 0, p = 0; row < HORIZON; row++) {
  for (let col = 0; col < WIDTH; col++, p++) {
    const out = COS - DOWN[row]! * SIN
    const elevation = Math.atan(-(SIN + DOWN[row]! * COS) / Math.hypot(RIGHT[col]!, out))
    skyCol[p] = (Math.atan2(RIGHT[col]!, out) / (2 * Math.PI)) * AROUND + AROUND
    skyRow[p] = Math.max(0, elevation / HIGHEST) * (ABOVE - 1)
  }
}

/** A pale sky over blurred buildings and trees; at dusk, street lamps and windows, out of focus. */
function drawDistance({ far }: Light, night: boolean) {
  const distance = new Float32Array(ABOVE * AROUND * 3)
  const top = night ? [0.021, 0.026, 0.043] : [0.62, 0.67, 0.74]
  const glowing = [1, 0.62, 0.26]
  for (let row = 0, at = 0; row < ABOVE; row++) {
    const elevation = (row / (ABOVE - 1)) * HIGHEST
    for (let col = 0; col < AROUND; col++) {
      const turn = col / AROUND
      const block = Math.floor(turn * 35)
      const angle = turn * 2 * Math.PI
      const trees = hash(block + 71) > 0.55 ? 0.018 * Math.sin(angle * 31) + 0.009 * Math.sin(angle * 83) : 0
      const built = Math.min(1, Math.max(0, (0.035 + 0.055 * hash(block) + trees - elevation) / 0.012 + 0.5))
      const shade = 0.7 + 0.6 * hash(block + 13)
      const sky = night ? 1 - elevation * 1.6 : 1 + elevation
      const cell = Math.floor(turn * 57)
      const aside = ((turn * 57 - cell - 0.5) / 57) * 2 * Math.PI
      const above = elevation - 0.02 - 0.05 * hash(cell + 5)
      const glow = night && hash(cell + 200) > 0.6 ? 0.5 * Math.exp(-(aside * aside + above * above) / 0.00007) : 0
      for (let i = 0; i < 3; i++) distance[at++] = top[i]! * sky * (1 - built) + far[i]! * shade * built + glow * glowing[i]!
    }
  }
  return distance
}
const dayDistance = drawDistance(DAY, false)
const duskDistance = drawDistance(DUSK, true)

/** Metres from the lens: right, down, out. */
type Seen = { right: number; down: number; out: number }

/** Draws what a reversing camera would see, left and right as in a mirror: the left of the car is on the left. */
export class CameraPicture {
  private readonly red = new Float32Array(PIXELS)
  private readonly green = new Float32Array(PIXELS)
  private readonly blue = new Float32Array(PIXELS)
  /** One over the distance of what is seen, 0 for the ground, which is behind everything. */
  private readonly nearness = new Float32Array(PIXELS)
  private readonly bright = new Float32Array(PIXELS)
  private readonly y = new Uint8Array(PIXELS)
  private readonly cb = new Uint8Array(PIXELS / 4)
  private readonly cr = new Uint8Array(PIXELS / 4)
  private readonly encoder = new JpegEncoder(WIDTH, HEIGHT, QUALITY)
  /** The part of each row that the shape being drawn covers. */
  private readonly from = new Float32Array(HEIGHT)
  private readonly to = new Float32Array(HEIGHT)
  private readonly random = randomFrom(3)
  private pose: Pose = { x: 0, y: 0, heading: 0 }
  private cos = 1
  private sin = 0
  private light = DAY
  private lamp = 0

  /** A JPEG. */
  draw({ pose, obstacles, markings, night, lit }: View) {
    this.pose = pose
    this.cos = Math.cos(pose.heading)
    this.sin = Math.sin(pose.heading)
    this.light = night ? DUSK : DAY
    this.lamp = lit ? this.light.lamp : 0
    this.nearness.fill(0)
    this.drawSky(night)
    this.drawGround()
    for (const marking of markings) this.drawMarking(marking)
    for (const obstacle of obstacles) this.drawShade(obstacle)
    for (const face of facesOf(obstacles)) this.drawFace(face)
    this.develop()
    return this.encoder.encode(this.y, this.cb, this.cr)
  }

  private toCamera([x, y]: Point, up: number): Seen {
    const dx = x - this.pose.x
    const dy = y - this.pose.y
    const behind = dx * this.sin - dy * this.cos - CAR.rearOverhang
    const under = UP - up
    return { right: dx * this.cos + dy * this.sin, down: under * COS - behind * SIN, out: behind * COS + under * SIN }
  }

  /** Above the horizon. Turning left sweeps the distance to the left of the mirrored picture. */
  private drawSky(night: boolean) {
    const { red, green, blue } = this
    const distance = night ? duskDistance : dayDistance
    const turned = Math.round((this.pose.heading / (2 * Math.PI)) * AROUND)
    for (let p = 0; p < HORIZON * WIDTH; p++) {
      const at = (skyRow[p]! * AROUND + ((skyCol[p]! + turned) & (AROUND - 1))) * 3
      red[p] = distance[at]!
      green[p] = distance[at + 1]!
      blue[p] = distance[at + 2]!
    }
  }

  private drawGround() {
    const { red, green, blue, lamp, cos, sin, pose } = this
    const { ambient, far } = this.light
    for (let row = HORIZON; row < HEIGHT; row++) {
      const out = UP / (SIN + DOWN[row]! * COS)
      const behind = out * (COS - DOWN[row]! * SIN) + CAR.rearOverhang
      const melted = Math.min(1, Math.max(0, (behind - FAR * 0.35) / (FAR * 0.65)))
      const sharp = 1 - melted
      const width = out / FOCAL
      // A spot of ground is seen flatter and flatter: neither its width nor its depth, something between.
      const level = levelFor(width * Math.sqrt(out / UP))
      const fine = rough[level]!
      const size = sizeOf(level)
      const mask = size - 1
      const scale = TEXELS / (1 << level)
      const wide = rough[Math.min(7, level + 3)]!
      const wideSize = sizeOf(Math.min(7, level + 3))
      const wideMask = wideSize - 1
      // The same surface eleven times larger, for stains that hide how the small one repeats.
      const wideScale = wideSize / 512 / 11 * TEXELS
      const x = pose.x + behind * sin
      const y = pose.y - behind * cos
      const lampHere = lamp * UP / (out * out * out)
      for (let col = 0, p = row * WIDTH; col < WIDTH; col++, p++) {
        const right = out * RIGHT[col]!
        // Large enough to stay positive: cutting the decimals must always go the same way.
        const u = x + right * cos + 3276.8
        const v = y + right * sin + 3276.8
        const spot = fine[(((v * scale) | 0) & mask) * size + (((u * scale) | 0) & mask)]!
        const stain = wide[(((v * wideScale) | 0) & wideMask) * wideSize + (((u * wideScale) | 0) & wideMask)]!
        const stone = 0.095 * spot * (stain * 1.1 - 0.1) * sharp
        const lit = lampHere * beam[p]!
        red[p] = stone * (ambient[0] + lit * LAMP_COLOUR[0]) + far[0] * melted
        green[p] = stone * (ambient[1] + lit * LAMP_COLOUR[1]) + far[1] * melted
        blue[p] = stone * 0.97 * (ambient[2] + lit * LAMP_COLOUR[2]) + far[2] * melted
      }
    }
  }

  /** Fills `from` and `to` with the columns that a convex shape covers. Returns its rows, the last one left out. */
  private outline(corners: readonly Seen[]): readonly [top: number, bottom: number] {
    const { from, to } = this
    const cols: number[] = []
    const rows: number[] = []
    let last = corners.at(-1)!
    for (const corner of corners) {
      if (last.out < NEAR !== corner.out < NEAR) {
        const share = (NEAR - last.out) / (corner.out - last.out)
        cols.push(WIDTH / 2 + (FOCAL * (last.right + (corner.right - last.right) * share)) / NEAR)
        rows.push(HEIGHT / 2 + (FOCAL * (last.down + (corner.down - last.down) * share)) / NEAR)
      }
      if (corner.out >= NEAR) {
        cols.push(WIDTH / 2 + (FOCAL * corner.right) / corner.out)
        rows.push(HEIGHT / 2 + (FOCAL * corner.down) / corner.out)
      }
      last = corner
    }
    if (!rows.length) return [0, 0]
    const top = Math.max(0, Math.ceil(Math.min(...rows) - 0.5))
    const bottom = Math.min(HEIGHT, Math.ceil(Math.max(...rows) - 0.5))
    for (let row = top; row < bottom; row++) {
      from[row] = WIDTH
      to[row] = 0
    }
    for (let i = 0, j = rows.length - 1; i < rows.length; j = i++) {
      const [high, low] = rows[i]! < rows[j]! ? [i, j] : [j, i]
      const slope = (cols[low]! - cols[high]!) / (rows[low]! - rows[high]!)
      const end = Math.min(bottom, Math.ceil(rows[low]! - 0.5))
      for (let row = Math.max(top, Math.ceil(rows[high]! - 0.5)); row < end; row++) {
        const col = cols[high]! + (row + 0.5 - rows[high]!) * slope
        if (col < from[row]!) from[row] = Math.max(0, col)
        if (col > to[row]!) to[row] = Math.min(WIDTH, col)
      }
    }
    return [top, bottom]
  }

  /** Paint on the ground, a little worn. */
  private drawMarking([a, b]: Marking) {
    const { red, green, blue, lamp, cos, sin, pose } = this
    const { ambient } = this.light
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const alongX = (b[0] - a[0]) / length
    const alongY = (b[1] - a[1]) / length
    const spread = LINE * 1.5
    const corner = ([x, y]: Point, along: number, aside: number) =>
      this.toCamera([x + alongX * along - alongY * aside, y + alongY * along + alongX * aside], 0)
    const [top, bottom] = this.outline([corner(a, -LINE, -spread), corner(b, LINE, -spread), corner(b, LINE, spread), corner(a, -LINE, spread)])
    const worn = rough[2]!
    const size = sizeOf(2)
    const mask = size - 1
    for (let row = Math.max(HORIZON, top); row < bottom; row++) {
      const out = UP / (SIN + DOWN[row]! * COS)
      const behind = out * (COS - DOWN[row]! * SIN) + CAR.rearOverhang
      const sharp = 1 - Math.min(1, Math.max(0, (behind - FAR * 0.35) / (FAR * 0.65)))
      const lampHere = lamp * UP / (out * out * out)
      // How much ground a pixel covers, in the direction that crosses the line.
      const across = Math.abs(alongX * sin - alongY * cos)
      const pixel = (out / FOCAL) * (across + (1 - across) * (out / UP))
      const full = Math.min(1, LINE / pixel)
      for (let col = this.from[row]! | 0, end = this.to[row]!, p = row * WIDTH + col; col < end; col++, p++) {
        const right = out * RIGHT[col]!
        const x = pose.x + behind * sin + right * cos
        const y = pose.y - behind * cos + right * sin
        const aside = Math.abs((x - a[0]) * alongY - (y - a[1]) * alongX)
        const along = (x - a[0]) * alongX + (y - a[1]) * alongY
        const inside = Math.min(LINE / 2 - aside, along, length - along)
        const wear = worn[((((y + 3276.8) * 40) | 0) & mask) * size + ((((x + 3276.8) * 40) | 0) & mask)]!
        const cover = Math.min(1, Math.max(0, inside / pixel + 0.5)) * full * Math.min(0.92, Math.max(0.25, 3.1 * wear - 2.1)) * sharp
        if (cover <= 0) continue
        const lit = lampHere * beam[p]!
        const keep = 1 - cover
        red[p] = red[p]! * keep + cover * 0.5 * (ambient[0] + lit * LAMP_COLOUR[0])
        green[p] = green[p]! * keep + cover * 0.5 * (ambient[1] + lit * LAMP_COLOUR[1])
        blue[p] = blue[p]! * keep + cover * 0.47 * (ambient[2] + lit * LAMP_COLOUR[2])
      }
    }
  }

  /** The sky does not reach the ground at the foot of an obstacle, and hardly under a car. */
  private drawShade({ kind, corners, height }: Obstacle) {
    const { red, green, blue, cos, sin, pose } = this
    const reach = Math.min(SHADE, height * 0.7)
    const deep = kind === 'car' ? 0.82 : 0.5
    const middleX = corners.reduce((sum, [x]) => sum + x, 0) / corners.length
    const middleY = corners.reduce((sum, [, y]) => sum + y, 0) / corners.length
    const sides = corners.map(([x, y], i) => {
      const next = corners[(i + 1) % corners.length]!
      const length = Math.hypot(next[0] - x, next[1] - y)
      const nx = (next[1] - y) / length
      const ny = (x - next[0]) / length
      const outward = (x - middleX) * nx + (y - middleY) * ny > 0 ? 1 : -1
      return { nx: nx * outward, ny: ny * outward, at: (x * nx + y * ny) * outward }
    })
    const spread = corners.map(([x, y]): Point => {
      const length = Math.hypot(x - middleX, y - middleY)
      const wider = 1 + (reach * 1.42) / length
      return [middleX + (x - middleX) * wider, middleY + (y - middleY) * wider]
    })
    const [top, bottom] = this.outline(spread.map(corner => this.toCamera(corner, 0)))
    for (let row = Math.max(HORIZON, top); row < bottom; row++) {
      const out = UP / (SIN + DOWN[row]! * COS)
      const behind = out * (COS - DOWN[row]! * SIN) + CAR.rearOverhang
      const startX = pose.x + behind * sin
      const startY = pose.y - behind * cos
      for (let col = this.from[row]! | 0, end = this.to[row]!, p = row * WIDTH + col; col < end; col++, p++) {
        const right = out * RIGHT[col]!
        const x = startX + right * cos
        const y = startY + right * sin
        let distance = -1
        let beyond = 0
        for (let i = 0; i < sides.length; i++) {
          const side = sides[i]!
          const away = x * side.nx + y * side.ny - side.at
          if (away > distance) distance = away
          if (away > 0) beyond += away * away
        }
        // Exact around a right angle, near enough elsewhere.
        if (beyond > 0) distance = sides.length === 4 ? Math.sqrt(beyond) : distance
        const open = distance <= 0 ? 0 : distance / reach
        if (open >= 1) continue
        const left = 1 - deep * (1 - open) * (1 - open)
        red[p]! *= left
        green[p]! *= left
        blue[p]! *= left
      }
    }
  }

  private drawFace({ corners, along, finish, colour, height }: Face) {
    const { red, green, blue, nearness, cos, sin } = this
    const { ambient } = this.light
    const seen = corners.map(([x, y, up]) => this.toCamera([x, y], up))
    const [top, bottom] = this.outline(seen)
    if (top >= bottom) return

    const o = seen[0]!
    const facing = planeOf(o, seen[1]!, seen[2]!)
    // Seen exactly by its edge.
    if (!facing) return
    const [nx, ny, nz, plane] = facing as unknown as [number, number, number, number]

    // It faces the lens: its own direction is the opposite of what is needed to have a positive distance.
    const upward = ny * COS + nz * SIN
    const sky = 0.58 + 0.42 * upward + 0.16 * Math.max(0, nx * 0.6 * cos - nz * 0.5)
    const [ambientRed, ambientGreen, ambientBlue] = [ambient[0] * sky, ambient[1] * sky, ambient[2] * sky]
    const [r, g, bl] = colour
    const lampHere = this.lamp * plane
    // Its own two directions seen from the lens: the one it runs along, and up.
    const ux = along[0] * cos + along[1] * sin
    const flat = along[0] * sin - along[1] * cos
    const uy = -flat * SIN
    const uz = flat * COS
    const start = o.right * ux + o.down * uy + o.out * uz
    const isLevel = upward > 0.9
    const painted = finish === 'paint'
    const smooth = painted || finish === 'plain'
    const inBlocks = finish === 'blocks'
    const isPost = finish === 'post'
    const stains = rough[4]!

    for (let row = top; row < bottom; row++) {
      const down = DOWN[row]!
      const first = Math.max(0, Math.ceil(this.from[row]! - 0.5))
      const end = Math.min(WIDTH, Math.ceil(this.to[row]! - 0.5))
      if (first >= end) continue
      const middle = plane / Math.max(1e-6, nx * RIGHT[(first + end) >> 1]! + ny * down + nz)
      const detail = smooth ? 0 : levelFor(middle / FOCAL)
      const texture = rough[detail]!
      const texels = sizeOf(detail)
      const mask = texels - 1
      const scale = TEXELS / (1 << detail)
      const joints = Math.min(1, Math.max(0, 1.4 - middle / 7))
      const lensDown = SIN + down * COS
      const lensOut = down * uy + uz
      for (let col = first, p = row * WIDTH + first; col < end; col++, p++) {
        const right = RIGHT[col]!
        const near = (nx * right + ny * down + nz) / plane
        if (near <= nearness[p]!) continue
        nearness[p] = near
        const out = 1 / near
        const up = UP - out * lensDown
        let look = 1
        let shine = 0
        if (painted) {
          // The sky in it, brighter towards the top.
          shine = upward > 0.3 ? 0.07 : 0.01 + 0.05 * Math.max(0, up / height)
        } else if (!smooth) {
          const u = out * (right * ux + lensOut) - start + 3276.8
          const v = isLevel ? out * (right * uz - lensOut * 0.5) + 3276.8 : up + 3276.8
          const spot = texture[(((v * scale) | 0) & mask) * texels + (((u * scale) | 0) & mask)]!
          look = 0.55 + 0.45 * spot
          if (inBlocks) {
            const stain = stains[(((v * 1.7) | 0) & 31) * 32 + (((u * 1.7) | 0) & 31)]!
            const course = up / 0.2
            const rowOfBlocks = course | 0
            const inCourse = course - rowOfBlocks
            const inBlock = (u + (rowOfBlocks & 1) * 0.25) * 2
            if (inCourse < 0.06 || inBlock - (inBlock | 0) < 0.025) look *= 1 - 0.28 * joints
            look *= (0.8 + 0.2 * stain) * (up < 0.45 ? 0.72 + 0.62 * up : 1)
          } else if (isPost) {
            if (up > height - 0.24 && up < height - 0.12) look *= 6.5
          } else if (!isLevel) look *= 0.75 + 0.25 * Math.min(1, up / height)
        }
        const lit = lampHere * near * near * near * beam[p]!
        const glint = shine * sky
        red[p] = r * look * (ambientRed + lit * LAMP_COLOUR[0]) + glint * ambient[0]
        green[p] = g * look * (ambientGreen + lit * LAMP_COLOUR[1]) + glint * ambient[1]
        blue[p] = bl * look * (ambientBlue + lit * LAMP_COLOUR[2]) + glint * ambient[2]
      }
    }
  }

  /** From light to a picture: exposure, soft lens, grain of the sensor. */
  private develop() {
    const { red, green, blue, bright, y, cb, cr, lamp } = this
    const { gain, ambient, grain: strength } = this.light
    const scale = (gain * TONES) / TONE_RANGE
    const last = TONES - 1
    const body = 0.05 * ambient[0] + lamp * 0.004
    for (let row = 0; row < HEIGHT; row += 2) {
      for (let col = 0, p = row * WIDTH, c = (row >> 1) * (WIDTH >> 1); col < WIDTH; col += 2, p += 2, c++) {
        let blueness = 0
        let redness = 0
        for (let i = 0; i < 4; i++) {
          const q = p + (i & 1) + (i >> 1) * WIDTH
          const own = bumper[q]!
          const exposure = vignette[q]! * scale
          const r = tone[Math.min(last, ((red[q]! * (1 - own) + body * own) * exposure) | 0)]!
          const g = tone[Math.min(last, ((green[q]! * (1 - own) + body * own) * exposure) | 0)]!
          const b = tone[Math.min(last, ((blue[q]! * (1 - own) + body * 1.06 * own) * exposure) | 0)]!
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          bright[q] = luma
          blueness += b - luma
          redness += r - luma
        }
        cb[c] = 128.5 + blueness * 0.141 * 0.85
        cr[c] = 128.5 + redness * 0.178 * 0.85
      }
    }
    let speck = (this.random() * 65536) | 0
    for (let row = 0, p = 0; row < HEIGHT; row++) {
      const above = row ? -WIDTH : 0
      const below = row < HEIGHT - 1 ? WIDTH : 0
      for (let col = 0; col < WIDTH; col++, p++) {
        const soft = (bright[p]! * 4 + bright[col ? p - 1 : p]! + bright[col < WIDTH - 1 ? p + 1 : p]! + bright[p + above]! + bright[p + below]!) * 0.125
        const value = soft + grain[speck++]! * strength
        y[p] = value < 0 ? 0 : value > 255 ? 255 : value
      }
    }
  }
}

/**
 * The flat surface through three points: its direction, away from the lens, then its distance. null when it goes through the lens.
 * In a Float64Array on purpose: with the car dead straight these are whole numbers, on which Bun 1.3.14 ends up compiling `drawFace`
 * into NaN, and the walls turn black.
 */
function planeOf(o: Seen, a: Seen, b: Seen) {
  const [ax, ay, az] = [a.right - o.right, a.down - o.down, a.out - o.out]
  const [bx, by, bz] = [b.right - o.right, b.down - o.down, b.out - o.out]
  const x = ay * bz - az * by
  const y = az * bx - ax * bz
  const z = ax * by - ay * bx
  const size = Math.hypot(x, y, z)
  const distance = (x * o.right + y * o.down + z * o.out) / size
  if (Math.abs(distance) < 1e-6) return null
  const flip = distance > 0 ? 1 / size : -1 / size
  return Float64Array.of(x * flip, y * flip, z * flip, Math.abs(distance))
}

/** A number between 0 and 1 for each whole one, without any order. */
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}
