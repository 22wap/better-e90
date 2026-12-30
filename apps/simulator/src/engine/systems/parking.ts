import { defineSystem } from '../system'

export const parking = defineSystem({
  name: 'parking',
  label: 'Stationnement',
  inputs: {},
  create: () => ({ step() {} }),
})
