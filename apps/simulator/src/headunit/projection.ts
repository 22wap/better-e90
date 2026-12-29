import type { Projection } from '@e90/protocol'

/** What each phone of the fake world can show on a car's screen. */
const kinds: Record<string, Projection['available']> = { 'iphone-arthur': 'carplay', 'pixel-camille': 'androidAuto', 'galaxy-nicolas': 'androidAuto' }

/** The head unit's own CarPlay and Android Auto app. */
export class Projector {
  current: Projection = { available: null, open: false }
  private phone: string | null = null

  /** What one phone was showing does not go on with another. */
  follow(phone: string | null) {
    if (phone === this.phone) return
    this.phone = phone
    this.current = { available: (phone && kinds[phone]) || null, open: false }
  }

  show() {
    if (!this.current.available) return 'Aucun téléphone compatible connecté'
    if (!this.current.open) this.current = { ...this.current, open: true }
  }

  hide() {
    if (this.current.open) this.current = { ...this.current, open: false }
  }
}
