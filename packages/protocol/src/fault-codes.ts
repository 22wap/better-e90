import type { Confidence } from './source'

export type FaultCode = { label: string; confidence: Confidence }

/**
 * Engine fault codes, as read from the car.
 *
 * BMW codes: descriptions of the N47 control unit D73N47A0, bmwteka.com/en/fault-codes/d73n47a0-<code>.
 * P0620 is the standard OBD code (SAE J2012): no BMW code for the alternator was found for this control unit.
 */
export const faultCodes: Readonly<Record<string, FaultCode>> = {
  '40E9': { label: 'Vanne EGR, position non atteinte', confidence: 'documented' },
  '4530': { label: 'Pression turbo trop basse', confidence: 'documented' },
  '480A': { label: 'Filtre à particules trop chargé', confidence: 'documented' },
  '4A64': { label: 'Bougie de préchauffage, cylindre 1', confidence: 'documented' },
  '4D03': { label: 'Capteur de pression du filtre à particules', confidence: 'documented' },
  P0620: { label: 'Alternateur, commande de charge', confidence: 'assumed' },
}
