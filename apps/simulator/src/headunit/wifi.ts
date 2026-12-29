import type { Wifi } from '@e90/protocol'

type Network = Wifi['networks'][number]

const SEARCH_SECONDS = 4
const RECONNECT_SECONDS = 2
const SHORTEST_PASSWORD = 8
/** Refuses every password, to see what the screen does with it. */
const STUBBORN = 'SFR_B1C8'
/** Only seen after a search. */
const DISTANT: Network = { name: 'Bbox-4F21A0', strength: 24, secured: true, known: false, connected: false }

export class WifiAdapter {
  current: Wifi = {
    enabled: true,
    searching: false,
    networks: [
      { name: 'iPhone d’Arthur', strength: 94, secured: true, known: true, connected: true },
      { name: 'Livebox-7A3C', strength: 71, secured: true, known: false, connected: false },
      { name: 'Parking Maillot', strength: 58, secured: false, known: false, connected: false },
      { name: STUBBORN, strength: 37, secured: true, known: false, connected: false },
    ],
  }
  /** What is around while the adapter is off. */
  private around = this.current.networks
  private searchLeft = 0
  private reconnectLeft = 0

  step(dt: number) {
    if (this.searchLeft > 0) {
      this.searchLeft -= dt
      if (this.searchLeft <= 0) {
        const { networks } = this.current
        this.update({ searching: false, networks: networks.some(({ name }) => name === DISTANT.name) ? networks : [...networks, DISTANT] })
      }
    }
    if (this.reconnectLeft > 0) {
      this.reconnectLeft -= dt
      const known = this.reconnectLeft <= 0 && this.current.networks.find(network => network.known)
      if (known) this.join(known.name)
    }
  }

  setEnabled(enabled: boolean) {
    if (enabled === this.current.enabled) return
    this.searchLeft = 0
    this.reconnectLeft = enabled ? RECONNECT_SECONDS : 0
    if (!enabled) this.around = this.current.networks.map(network => ({ ...network, connected: false }))
    this.update({ enabled, searching: false, networks: enabled ? this.around : [] })
  }

  search() {
    if (!this.current.enabled) return 'Wi-Fi désactivé'
    this.searchLeft = SEARCH_SECONDS
    this.update({ searching: true })
  }

  connect(name: string, password?: string) {
    const network = this.current.networks.find(network => network.name === name)
    if (!network) return 'Réseau introuvable'
    if (network.secured && !network.known) {
      if (!password) return 'Mot de passe nécessaire'
      if (password.length < SHORTEST_PASSWORD || name === STUBBORN) return 'Mot de passe incorrect'
    }
    this.join(name)
  }

  forget(name: string) {
    this.update({ networks: this.current.networks.map(network => (network.name === name ? { ...network, known: false, connected: false } : network)) })
  }

  private join(name: string) {
    this.reconnectLeft = 0
    this.update({
      networks: this.current.networks.map(network => ({ ...network, known: network.known || network.name === name, connected: network.name === name })),
    })
  }

  private update(change: Partial<Wifi>) {
    this.current = { ...this.current, ...change }
  }
}
