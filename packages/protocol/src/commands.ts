import { bool, fieldError, num, oneOf, type FieldMap, type FieldValue } from './fields'

export type Command<A extends FieldMap = FieldMap> = {
  label: string
  args: A
  /** Refused while the car is rolling when false. */
  whileMoving: boolean
}

const command = <A extends FieldMap>(label: string, args: A, options: { whileMoving: boolean }): Command<A> => ({ label, args, ...options })

/**
 * The closed list of what the screen may ask the car to do.
 * Keys, immobiliser, coding and flashing must never be added here.
 */
export const commands = {
  'body.moveWindow': command(
    'Bouger une vitre',
    { window: oneOf('Vitre', ['frontLeft', 'frontRight', 'rearLeft', 'rearRight']), action: oneOf('Action', ['open', 'close', 'stop']) },
    { whileMoving: true },
  ),
  'body.lock': command('Verrouillage', { action: oneOf('Action', ['lock', 'unlock', 'unlockDriver']) }, { whileMoving: false }),
  'body.openBoot': command('Ouvrir le coffre', {}, { whileMoving: false }),
  'body.foldMirrors': command('Rétroviseurs', { folded: bool('Rabattus') }, { whileMoving: false }),
  'lights.setLamp': command(
    'Allumer une lampe',
    { lamp: oneOf('Lampe', ['parking', 'lowBeam', 'highBeam', 'fogFront', 'fogRear']), on: bool('Allumée') },
    { whileMoving: false },
  ),
  'lights.setSwitch': command('Commande des feux', { position: oneOf('Position', ['auto', 'off', 'parking', 'on']) }, { whileMoving: false }),
  'lights.setIndicator': command('Clignotants', { indicator: oneOf('Côté', ['off', 'left', 'right', 'hazard']) }, { whileMoving: true }),
  'lights.setInterior': command('Éclairage intérieur', { level: num('Niveau', { unit: '%', min: 0, max: 100 }) }, { whileMoving: true }),
  'environment.wipe': command('Un balayage', {}, { whileMoving: true }),
  'climate.setTemperature': command(
    'Consigne de température',
    { side: oneOf('Côté', ['left', 'right', 'both']), temperature: num('Température', { unit: '°C', min: 16, max: 28, step: 0.5, default: 21 }) },
    { whileMoving: true },
  ),
  'climate.setFan': command('Ventilation', { level: num('Niveau', { min: 0, max: 7 }) }, { whileMoving: true }),
  'climate.press': command(
    'Touche de climatisation',
    {
      button: oneOf('Touche', ['auto', 'maxCooling', 'compressor', 'recirculation', 'windscreen', 'face', 'feet', 'defrostFront', 'defrostRear', 'residualHeat', 'off']),
    },
    { whileMoving: true },
  ),
  'engine.setStopStart': command('Stop-start', { enabled: bool('Autorisé', true) }, { whileMoving: true }),
}

export type CommandName = keyof typeof commands
type ArgumentValues<A extends FieldMap> = { [K in keyof A]: FieldValue<A[K]> }
export type CommandArgs<N extends CommandName> = ArgumentValues<(typeof commands)[N]['args']>
export const isCommandName = (name: string): name is CommandName => Object.hasOwn(commands, name)

export type CommandRefusal = 'unknownCommand' | 'invalidArguments' | 'moving' | 'unavailable' | 'offline'
/** `detail`: for `unavailable`, a short French reason to show as is; otherwise technical. */
export type CommandResult = { ok: true } | { ok: false; reason: CommandRefusal; detail?: string }

/** Returns why these arguments do not fit the command, or null when they do. */
export function argumentsError(name: CommandName, args: unknown): string | null {
  if (typeof args !== 'object' || args === null) return 'expected an object'
  const fields: FieldMap = commands[name].args
  for (const key of Object.keys(args)) if (!Object.hasOwn(fields, key)) return `unknown argument ${key}`
  for (const [key, field] of Object.entries(fields)) {
    const error = fieldError(field, (args as Record<string, unknown>)[key])
    if (error) return `${key}: ${error}`
  }
  return null
}
