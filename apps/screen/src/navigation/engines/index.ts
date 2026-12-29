import { firstAble } from './first-able'
import { onboard } from './onboard'
import { valhalla } from './valhalla'

/** The engines in use. On board first, online when it cannot answer: nothing outside this folder knows which. */
export { places as placeFinder } from './places'
export const prepareAddresses = onboard.prepare

/** `?routes=http://host:port` for a service that stands elsewhere. Same requests and answers on the bench and in the car. */
const onBoard = valhalla({
  address: new URLSearchParams(location.search).get('routes') ?? `http://${location.hostname}:4300`,
  timeoutMs: 5000,
  reach: 1000,
})

/** Public instance of FOSSGIS: one request per real need, and say who asks. */
const online = valhalla({
  address: 'https://valhalla1.openstreetmap.de',
  timeoutMs: 8000,
  headers: { 'X-Client-Id': 'e90-cockpit' },
})

export const routeEngine = firstAble(onBoard, online)
