import { clamp01, curve, lerp, smoothstep, type P2, type Surface } from './surface'

/** The E90's volumes as functions, left side only (x >= 0). Panels are cut out of these sheets, so they always line up. */

export const axle = { front: 1.495, rear: -1.265, height: 0.316, track: 1.5 }
export const ARCH = 0.362
export const SILL = 0.17

const HALF_WIDTH = 0.91
const HALF_LENGTH = 2.265
/** Superellipse seen from above: the front corners are rounder than the rear ones. */
const plan = { front: { n: 2.4, m: 8 }, rear: { n: 3, m: 10 } }

const widthAt = (z: number) => {
  const { n, m } = z > 0 ? plan.front : plan.rear
  return HALF_WIDTH * Math.max(0, 1 - (Math.abs(z) / HALF_LENGTH) ** m) ** (1 / n)
}
const lengthAt = (x: number, end: 'front' | 'rear') => HALF_LENGTH * (1 - (x / HALF_WIDTH) ** plan[end].n) ** (1 / plan[end].m)

type Station = { s: number; x: number; z: number }

/** The outline walked from the front centre to the rear centre; s is the distance walked. */
const stations = (() => {
  const turn = { front: 0.74, rear: 0.78 }
  const list: Station[] = []
  const add = (x: number, z: number) => {
    const last = list.at(-1)
    list.push({ s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0, x, z })
  }
  for (let i = 0; i <= 80; i++) add((turn.front * i) / 80, lengthAt((turn.front * i) / 80, 'front'))
  const from = lengthAt(turn.front, 'front')
  const to = -lengthAt(turn.rear, 'rear')
  for (let i = 1; i <= 400; i++) add(widthAt(lerp(from, to, i / 400)), lerp(from, to, i / 400))
  for (let i = 79; i >= 0; i--) add((turn.rear * i) / 80, -lengthAt((turn.rear * i) / 80, 'rear'))
  return list
})()

/** s of the rear centre. */
export const END = stations.at(-1)!.s

function search(value: number, key: 's' | 'z') {
  const rising = key === 's'
  let low = 0
  let high = stations.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (stations[mid]![key] <= value === rising) low = mid
    else high = mid
  }
  const from = stations[low]!
  const to = stations[high]!
  return { from, to, k: (value - from[key]) / (to[key] - from[key]) }
}

export function sAtZ(z: number) {
  const { from, to, k } = search(z, 'z')
  return lerp(from.s, to.s, k)
}

export function sAtX(x: number, end: 'front' | 'rear') {
  const z = lengthAt(x, end)
  return sAtZ(end === 'front' ? z : -z)
}

type Outline = { x: number; z: number; nx: number; nz: number }

function outline(s: number): Outline {
  const mirror = s < 0 || s > END
  const { from, to, k } = search(s < 0 ? -s : s > END ? 2 * END - s : s, 's')
  let x = lerp(from.x, to.x, k)
  let z = lerp(from.z, to.z, k)
  // Back on the exact curve: straight chords would show as facets in the reflections.
  if (Math.abs(to.z - from.z) > Math.abs(to.x - from.x)) x = widthAt(z)
  else z = Math.sign(z) * lengthAt(x, z > 0 ? 'front' : 'rear')
  const { n, m } = z > 0 ? plan.front : plan.rear
  const gx = (n / HALF_WIDTH) * (x / HALF_WIDTH) ** (n - 1)
  const gz = (m / HALF_LENGTH) * (Math.abs(z) / HALF_LENGTH) ** (m - 1) * Math.sign(z)
  const length = Math.hypot(gx, gz)
  return { x: mirror ? -x : x, z, nx: (mirror ? -gx : gx) / length, nz: gz / length }
}

/** What each end and the flanks do differently, mixed by where the outline faces. */
const zones = {
  side: { top: 0.1, tuck: 0.06, bend: 0.5, across: 0.045, rise: 0.036 },
  front: { top: 0.16, tuck: 0.1, bend: 0.5, across: 0.055, rise: 0.034 },
  rear: { top: 0.09, tuck: 0.09, bend: 0.9, across: 0.034, rise: 0.022 },
}
type Trait = keyof typeof zones.side

const trait = (at: Outline, name: Trait) => {
  const share = at.nz * at.nz
  return lerp(zones.side[name], zones[at.nz > 0 ? 'front' : 'rear'][name], share)
}

const bonnetLine = curve(
  [-2.2, 1.034],
  [-2.05, 1.03],
  [-1.8, 1.043],
  [-1.5, 1.045],
  [-0.5, 1.02],
  [0.5, 0.995],
  [0.95, 0.982],
  [1.2, 0.945],
  [1.5, 0.893],
  [1.8, 0.836],
  [2, 0.786],
  [2.12, 0.752],
  [2.3, 0.67],
)
const bonnetFall = curve([-2.2, 0.045], [-1.6, 0.055], [-1.1, 0.065], [0, 0.075], [0.95, 0.075], [1.5, 0.04], [2.1, 0.03])

/** Bonnet, boot lid and shoulders, seen from above. */
export function deckHeight(x: number, z: number) {
  const across = Math.abs(x)
  const crown = bonnetLine(z) - bonnetFall(z) * (across / 0.8) ** 2.4
  if (z < 0.9) return crown
  const ridge = lerp(0.54, 0.24, clamp01((z - 0.95) / 1.15))
  return (
    crown + lerp(0.016, 0.008, clamp01((z - 0.95) / 1.15)) * (1 - smoothstep(ridge - 0.07, ridge + 0.07, across)) * smoothstep(0.9, 1, z)
  )
}

/** a = x, b = -z */
export const deck: Surface = (a, b, out) => out.set(a, deckHeight(a, -b), -b)

const SHOULDER_TURN = (80 * Math.PI) / 180

/** Where the shoulder meets the deck. */
export function shoulderEdge(s: number): Outline & { y: number } {
  const at = outline(s)
  const inset = trait(at, 'top')
  const x = at.x - at.nx * inset
  const z = at.z - at.nz * inset
  return { ...at, x, z, y: deckHeight(x, z) }
}

/** Top of the vertical part of the flank, just under the rounded shoulder. */
export const wallTop = (s: number) => {
  const edge = shoulderEdge(s)
  return edge.y - trait(edge, 'rise')
}

const sideCrease = curve([-2.2, 0.83], [-1.2, 0.8], [0.9, 0.742], [1.6, 0.7], [2, 0.66])

/** The line running through the door handles; at both ends it becomes the widest line of the bumper. */
export function crease(s: number) {
  const at = outline(s)
  return lerp(sideCrease(at.z), at.nz > 0 ? 0.47 : 0.56, at.nz * at.nz)
}

/** The flanks and both ends: a = s, b = height. */
export const skin: Surface = (s, y, out) => {
  const at = outline(s)
  const line = lerp(sideCrease(at.z), at.nz > 0 ? 0.47 : 0.56, at.nz * at.nz)
  let inset: number
  if (y < line) inset = trait(at, 'tuck') * ((line - y) / (line - SILL)) ** 2.2
  else {
    const k = (y - line) / (wallTop(s) - line)
    const bend = trait(at, 'bend')
    inset = (trait(at, 'top') - trait(at, 'across') * (1 - Math.cos(SHOULDER_TURN))) * (bend * k + (1 - bend) * k * k)
  }
  const arch = Math.hypot(at.z - (at.z > 0 ? axle.front : axle.rear), y - axle.height) - ARCH
  if (arch < 0.2) inset -= 0.013 * Math.exp(-((arch / 0.05) ** 2))
  return out.set(at.x - at.nx * inset, y, at.z - at.nz * inset)
}

/** The rounded shoulder: a = s, b from 0 (top of the flank) to 1 (deck). */
export const shoulder: Surface = (s, b, out) => {
  const edge = shoulderEdge(s)
  const angle = b * SHOULDER_TURN
  const inwards = trait(edge, 'across') * (Math.cos(angle) - Math.cos(SHOULDER_TURN))
  const height = edge.y - trait(edge, 'rise') * (1 - Math.sin(angle) / Math.sin(SHOULDER_TURN))
  return out.set(edge.x + edge.nx * inwards, height, edge.z + edge.nz * inwards)
}

/** Side glass is a slice of a cylinder, so that it can slide down into the door. */
export const glass = { radius: 1.3, lean: (14 * Math.PI) / 180, belt: 0.93, half: 0.805 }
export const glassAxis = { x: glass.half - glass.radius * Math.cos(glass.lean), y: glass.belt - glass.radius * Math.sin(glass.lean) }
const taper = curve([-1.7, -0.1], [-1.1, -0.05], [-0.3, 0], [0.4, 0], [0.9, -0.025])

export const cabinHalf = (z: number, y: number) => glassAxis.x + Math.sqrt(glass.radius ** 2 - (y - glassAxis.y) ** 2) + taper(z)

/** Side windows and pillars: a = -z, b = height. */
export const cabin: Surface = (a, b, out) => out.set(cabinHalf(-a, b), b, -a)

/** The frame of the cabin from the windscreen base to the boot, on the side and on the centre line, station by station. */
const frame: { side: P2; centre: P2 }[] = [
  { side: [0.9, 0.925], centre: [1.08, 0.972] },
  { side: [0.55, 1.125], centre: [0.72, 1.175] },
  { side: [0.3, 1.262], centre: [0.44, 1.32] },
  { side: [0.13, 1.33], centre: [0.26, 1.386] },
  { side: [-0.12, 1.367], centre: [-0.08, 1.415] },
  { side: [-0.45, 1.376], centre: [-0.45, 1.42] },
  { side: [-0.78, 1.35], centre: [-0.82, 1.395] },
  { side: [-1.0, 1.292], centre: [-1.06, 1.332] },
  { side: [-1.28, 1.158], centre: [-1.36, 1.19] },
  { side: [-1.6, 0.985], centre: [-1.7, 1.044] },
]
const along = (pick: (station: (typeof frame)[number]) => number) => curve(...frame.map((station, i): P2 => [i, pick(station)]))
const sideZ = along(f => f.side[0])
const sideY = along(f => f.side[1])
const centreZ = along(f => f.centre[0])
const centreY = along(f => f.centre[1])

/** Windscreen, roof and rear window in one sheet: a from the centre (0) to the frame (1), b = station. */
export const canopy: Surface = (a, b, out) => {
  const y = sideY(b)
  const z = sideZ(b)
  const k = 1 - Math.abs(a) ** 2.2
  return out.set(a * cabinHalf(z, y), lerp(y, centreY(b), k), lerp(z, centreZ(b), k))
}

export const frameZ = sideZ

/** Height of the cabin frame above a point of the flank. */
const frameHeight = curve(...frame.map(f => f.side).toReversed())
export const PILLAR = 0.042
/** Lower edge of the painted pillars and roof rail. */
export const railAt = (z: number) => frameHeight(z) - PILLAR
export const beltAt = (z: number) => shoulderEdge(sAtZ(z)).y

/** Shut lines of the doors: z for a height. Below the belt; the frames above follow the pillars. */
export const doorEdge = {
  front: curve([0.2, 0.88], [0.55, 0.892], [0.94, 0.868]),
  middle: curve([0.2, -0.165], [0.6, -0.172], [0.94, -0.172]),
  rear: curve([0.2, -0.842], [0.32, -0.843], [0.44, -0.872], [0.56, -0.945], [0.68, -1.035], [0.8, -1.1], [0.97, -1.128]),
}

export type Edge = (y: number) => number
export const edgeS =
  (edge: Edge, shift = 0): Edge =>
  y =>
    sAtZ(edge(y)) + shift

/** z where the lamps start on the flanks. */
export const HEADLAMP_BACK = 1.8
export const LAMP_FRONT = -1.82

/** The same shut lines, and the one of the boot, along the outline. */
export const cut = {
  headlampTail: sAtZ(HEADLAMP_BACK),
  tailLamp: sAtZ(LAMP_FRONT),
  bootLid: sAtX(0.6, 'rear'),
}

export const bumperTop = {
  front: curve([0, 0.572], [sAtX(0.6, 'front'), 0.585], [cut.headlampTail, 0.645]),
  rear: 0.655,
}
