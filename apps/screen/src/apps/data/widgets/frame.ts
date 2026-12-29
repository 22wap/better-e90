import { COLUMNS, ROWS, type Size } from '../grid'

/** The page below its row of names, in pixels. */
const PAGE = { width: 1816, height: 648 }
export const CELL = { width: PAGE.width / COLUMNS, height: PAGE.height / ROWS }
export const PADDING = { x: 24, y: 16 }

/** Room inside a widget. */
export const innerSize = ({ w, h }: Size) => ({ width: Math.floor(w * CELL.width) - 2 * PADDING.x, height: h * CELL.height - 2 * PADDING.y })

/** Width of one figure of the font, for one pixel of size. */
const FIGURE = 0.5
/** The largest size, up to `wanted`, at which `length` characters fit in `width`. */
export const fittingSize = (length: number, width: number, wanted: number) => Math.min(wanted, Math.floor(width / (length * FIGURE)))
