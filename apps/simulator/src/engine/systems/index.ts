import type { System } from '../system'
import { alerts } from './alerts'
import { body } from './body'
import { climate } from './climate'
import { controls } from './controls'
import { drive } from './drive'
import { engine } from './engine'
import { environment } from './environment'
import { lights } from './lights'
import { power } from './power'
import { trip } from './trip'

/** Step order: causes first. A system reading a later one sees its value from the previous step (20 ms ago). */
export const systems = [environment, controls, power, drive, engine, body, lights, climate, trip, alerts] as unknown as readonly System[]
