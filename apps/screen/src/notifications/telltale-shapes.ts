import type { TelltaleId } from './telltales'

const wheels = 'M9 17.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M19 17.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M9 17.5h6'
const brackets = 'M4.6 5a10 10 0 0 0 0 14M19.4 5a10 10 0 0 1 0 14M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0'

/** The symbols of a dashboard, which lucide does not have, drawn as it would: strokes on a 24 x 24 grid. */
export const shapes: Record<TelltaleId, string> = {
  belt: 'M15 4.8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 21.5V18a7 7 0 0 1 14 0v3.5M7.2 12.9l9.6 7.1M5 20h14',
  doors: 'M7 6.5a5 4.5 0 0 1 10 0v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 19.5zM7 9.3q5-2.2 10 0M7 18q5 1.4 10 0',
  boot: `${wheels}M5 17.5H3a1 1 0 0 1-1-1V14q0-1.3 1.3-1.6L6.8 11.6 9.4 8.6q.6-.6 1.5-.6h3.2q.9 0 1.5.6l2.4 3 4 1.2v3.7a1 1 0 0 1-1 1h-2M18 11.6 21.6 5`,
  bonnet: `${wheels}M19 17.5h2a1 1 0 0 0 1-1V14q0-1.3-1.3-1.6l-3.1-.8L15 8.6q-.6-.6-1.5-.6h-3.4q-.9 0-1.5.6l-2.6 3-4 1.2v3.7a1 1 0 0 0 1 1h2M6 11.6 2.4 5`,
  brakes: `${brackets}M12 8.8v3.6M12 15.2h.01`,
  handbrake: `${brackets}M10.4 15.2V8.8h2.2a1.9 1.9 0 0 1 0 3.8h-2.2`,
  tyres: 'M7.2 3C5 5.6 4 8.8 4 12c0 2.5.8 4.6 2.3 6h11.4C19.2 16.6 20 14.5 20 12c0-3.2-1-6.4-3.2-9M6.5 18v3M10.2 18v3M13.8 18v3M17.5 18v3M12 6.5v5M12 14.6h.01',
  oil: 'M6 11h8.5l5.5-2.5 1.5 1L16 17.5H7a1 1 0 0 1-1-1zM6 14.5 2.5 12V9.5L6 11M10 11V8M7.8 8h4.4M21.5 13.5q1.2 1.7 1.2 2.4a1.2 1.2 0 0 1-2.4 0q0-.7 1.2-2.4',
  coolant: 'M12 14V3M12 4h3.5M12 7.3h3.5M12 10.6h3.5M13.8 15.8a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0M2 15.5q1.5-1.2 3 0t3 0M16 15.5q1.5-1.2 3 0t3 0M2 20.5q1.7-1.3 3.3 0t3.3 0 3.4 0 3.3 0 3.3 0 3.4 0',
  battery: 'M4 8h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1M5.5 8V5.5h3.5V8M15 8V5.5h3.5V8M6 13.5h4M14 13.5h4M16 11.5v4',
  engine: 'M9 5h6M12 5v3M5 9.5 6.5 8H15l3 3h1.5V9.5H22v8h-2.5V16H18l-2.5 3H9l-2.5-2.5H5zM2 9.5v7M2 13h3',
  fuel: 'M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16M2 21h13M3 9h11',
  stop: 'M8 2h8l6 6v8l-6 6H8l-6-6V8zM12 7.5v5M12 16h.01',
}

/** On top of `doors`, whose car is seen from above, going up. */
export const openDoors = { frontLeft: 'M7 9.3l-5.5 3.5', frontRight: 'M17 9.3l5.5 3.5', rearLeft: 'M7 14l-5.5 3.5', rearRight: 'M17 14l5.5 3.5' }
