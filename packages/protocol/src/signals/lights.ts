import { bool, num, oneOf, texts } from '../fields'
import { broadcast, diagnostic, signal } from '../source'

export const lights = {
  'lights.switch': signal(oneOf('Commande des feux', ['off', 'parking', 'auto', 'on'], 'auto'), diagnostic('FRM', 'STATUS_DIGITAL_INPUTS', 'documented'), 2),
  'lights.parking': signal(bool('Veilleuses'), broadcast('0x21A', 'bench'), 5),
  'lights.lowBeam': signal(bool('Feux de croisement'), broadcast('0x21A'), 5),
  'lights.highBeam': signal(bool('Feux de route'), broadcast('0x21A', 'bench'), 5),
  'lights.fogFront': signal(bool('Antibrouillards avant'), broadcast('0x21A', 'bench'), 5),
  'lights.fogRear': signal(bool('Antibrouillard arrière'), broadcast('0x21A'), 5),
  'lights.brake': signal(bool('Feux stop'), broadcast('0x21A', 'bench'), 10),
  'lights.reverse': signal(bool('Feux de recul'), broadcast('0x21A'), 5),
  'lights.indicator': signal(oneOf('Clignotants', ['off', 'left', 'right', 'hazard']), broadcast('0x1F6', 'bench'), 10),
  'lights.indicatorLit': signal(bool('Clignotant allumé à cet instant'), broadcast('0x1F6'), 10),
  'lights.interior': signal(num('Éclairage intérieur', { unit: '%', min: 0, max: 100 }), broadcast('0x2F6', 'bench'), 5),
  'lights.dashDimmer': signal(num("Éclairage de l'instrumentation", { unit: '%', min: 0, max: 100, default: 100 }), broadcast('0x202', 'bench'), 5),
  'lights.failedBulbs': signal(texts('Ampoules grillées'), diagnostic('FRM', 'STATUS_LAMPEN_DEFEKTE', 'documented'), 0.2),
  'lights.stalk': signal(oneOf('Commodo des feux', ['none', 'left', 'right', 'high', 'flash']), broadcast('0x1EE'), 10),
  'lights.interiorFront': signal(bool('Plafonnier avant'), broadcast('0x2F6', 'bench'), 5),
  'lights.interiorRear': signal(bool('Plafonnier arrière'), broadcast('0x2F6', 'bench'), 5),
}
