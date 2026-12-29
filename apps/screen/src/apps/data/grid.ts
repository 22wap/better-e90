/** In cells, from the top left corner. */
export type Area = { x: number; y: number; w: number; h: number }
export type Size = { w: number; h: number }

export const COLUMNS = 12
export const ROWS = 6

const overlap = (a: Area, b: Area) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export const isFree = (area: Area, others: readonly Area[]) =>
  area.x >= 0 && area.y >= 0 && area.x + area.w <= COLUMNS && area.y + area.h <= ROWS && !others.some(other => overlap(area, other))

/** The first free place in one direction, jumping over what stands in between. null: there is none. */
export function moved({ x, y, w, h }: Area, dx: number, dy: number, others: readonly Area[]): Area | null {
  for (let left = x + dx, top = y + dy; left >= 0 && top >= 0 && left + w <= COLUMNS && top + h <= ROWS; left += dx, top += dy) {
    const area = { x: left, y: top, w, h }
    if (isFree(area, others)) return area
  }
  return null
}

/** One cell more or less, to the right or downwards, or to the other side when that one is taken. null: impossible. */
export function resized({ x, y, w, h }: Area, dw: number, dh: number, least: Size, others: readonly Area[]): Area | null {
  const size = { w: w + dw, h: h + dh }
  if (size.w < least.w || size.h < least.h) return null
  const candidates = [
    { x, y, ...size },
    { x: x - dw, y: y - dh, ...size },
  ]
  return candidates.find(area => isFree(area, others)) ?? null
}

/** The largest free area that covers a cell, up to `wanted`. null: not even the smallest size fits there. */
export function placeAt(cell: { x: number; y: number }, wanted: Size, least: Size, others: readonly Area[]): Area | null {
  let best: Area | null = null
  for (let w = wanted.w; w >= least.w; w--)
    for (let h = wanted.h; h >= least.h; h--) {
      if (best && w * h <= best.w * best.h) continue
      search: for (let x = cell.x; x > cell.x - w; x--)
        for (let y = cell.y; y > cell.y - h; y--) {
          const area = { x, y, w, h }
          if (!isFree(area, others)) continue
          best = area
          break search
        }
    }
  return best
}
