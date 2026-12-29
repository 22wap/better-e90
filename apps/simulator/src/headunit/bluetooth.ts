import type { Bluetooth } from '@e90/protocol'

type Paired = Bluetooth['devices'][number]
type Neighbour = Omit<Paired, 'connected'>

const SEARCH_SECONDS = 9
/** Seconds between two devices found. */
const FIND_EVERY = 2
const VISIBLE_SECONDS = 120
const PAIRING_SECONDS = 30
const RECONNECT_SECONDS = 2
/** Seconds for one percent of battery. */
const BATTERY_SECONDS = 240

/** Paired once, left at home: connecting to it fails. */
const ABSENT = 'headphones'

/** One phone of each sort, for the panel to choose from. */
const phones = { iphone: 'iphone-arthur', android: 'galaxy-nicolas', basic: 'nokia-225' } as const

const pairingCode = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')

export class BluetoothAdapter {
  current: Bluetooth = {
    enabled: true,
    visible: false,
    searching: false,
    devices: [
      { id: phones.iphone, name: 'iPhone d’Arthur', kind: 'phone', connected: true, battery: 78 },
      { id: ABSENT, name: 'Casque WH-1000XM5', kind: 'audio', connected: false, battery: null },
    ],
    found: [],
    pairing: null,
  }
  /** Within reach and not paired. */
  private around: Neighbour[] = [
    { id: 'pixel-camille', name: 'Pixel 9 de Camille', kind: 'phone', battery: 54 },
    { id: 'jbl-go', name: 'JBL Go 4', kind: 'audio', battery: 88 },
    { id: phones.android, name: 'Galaxy S24 de Nicolas', kind: 'phone', battery: 31 },
    { id: phones.basic, name: 'Nokia 225', kind: 'phone', battery: 92 },
  ]
  private lastPhone: string = phones.iphone
  private searchLeft = 0
  private visibleLeft = 0
  private pairingLeft = 0
  private reconnectLeft = 0
  private batteryLeft = BATTERY_SECONDS

  get phone() {
    return this.current.devices.find(({ kind, connected }) => kind === 'phone' && connected) ?? null
  }

  step(dt: number) {
    if (this.searchLeft > 0) {
      this.searchLeft -= dt
      const due = Math.floor((SEARCH_SECONDS - this.searchLeft) / FIND_EVERY)
      const { found } = this.current
      if (found.length < Math.min(due, this.around.length)) this.update({ found: this.around.slice(0, due).map(({ id, name }) => ({ id, name })) })
      if (this.searchLeft <= 0) this.update({ searching: false })
    }
    if (this.visibleLeft > 0) {
      this.visibleLeft -= dt
      if (this.visibleLeft <= 0) this.update({ visible: false })
    }
    if (this.pairingLeft > 0) {
      this.pairingLeft -= dt
      if (this.pairingLeft <= 0) this.update({ pairing: null })
    }
    if (this.reconnectLeft > 0) {
      this.reconnectLeft -= dt
      if (this.reconnectLeft <= 0) this.connectPhone()
    }
    this.batteryLeft -= dt
    if (this.batteryLeft <= 0) {
      this.batteryLeft = BATTERY_SECONDS
      this.update({
        devices: this.current.devices.map(device =>
          device.connected && device.battery !== null ? { ...device, battery: Math.max(1, device.battery - 1) } : device,
        ),
      })
    }
  }

  setEnabled(enabled: boolean) {
    if (enabled === this.current.enabled) return
    this.searchLeft = this.visibleLeft = this.pairingLeft = 0
    this.reconnectLeft = enabled ? RECONNECT_SECONDS : 0
    const devices = this.current.devices.map(device => ({ ...device, connected: false }))
    this.update({ enabled, visible: false, searching: false, found: [], pairing: null, devices })
  }

  setVisible(visible: boolean) {
    if (!this.current.enabled) return 'Bluetooth désactivé'
    this.visibleLeft = visible ? VISIBLE_SECONDS : 0
    this.update({ visible })
  }

  search() {
    if (!this.current.enabled) return 'Bluetooth désactivé'
    this.searchLeft = SEARCH_SECONDS
    this.update({ searching: true, found: [] })
  }

  pair(id: string) {
    const device = this.current.found.find(device => device.id === id)
    if (!device) return 'Appareil introuvable'
    return this.startPairing(device)
  }

  /** An unknown phone asks by itself. */
  receivePairing() {
    if (!this.current.enabled) return 'Bluetooth désactivé'
    const phone = this.around.find(({ kind }) => kind === 'phone')
    return phone ? this.startPairing(phone) : 'Plus aucun téléphone inconnu à proximité'
  }

  answerPairing(accept: boolean) {
    const { pairing } = this.current
    if (!pairing) return 'Aucune demande en cours'
    this.pairingLeft = 0
    this.update({ pairing: null })
    if (!accept) return
    this.admit(pairing.id)
    this.connect(pairing.id)
  }

  connect(id: string) {
    if (!this.current.enabled) return 'Bluetooth désactivé'
    const device = this.current.devices.find(device => device.id === id)
    if (!device) return 'Appareil introuvable'
    if (id === ABSENT) return 'Appareil hors de portée'
    this.reconnectLeft = 0
    if (device.kind === 'phone') this.lastPhone = id
    // One phone at a time, as on most head units.
    this.update({
      devices: this.current.devices.map(other =>
        other.id === id ? { ...other, connected: true } : other.kind === 'phone' && device.kind === 'phone' ? { ...other, connected: false } : other,
      ),
    })
  }

  disconnect(id: string) {
    this.update({ devices: this.current.devices.map(device => (device.id === id ? { ...device, connected: false } : device)) })
  }

  forget(id: string) {
    const device = this.current.devices.find(device => device.id === id)
    if (!device) return 'Appareil introuvable'
    if (id !== ABSENT) this.around = [...this.around, { id, name: device.name, kind: device.kind, battery: device.battery }]
    this.update({ devices: this.current.devices.filter(device => device.id !== id) })
  }

  /** The usual phone comes back within reach. */
  connectPhone() {
    if (!this.current.enabled) return 'Bluetooth désactivé'
    const paired = this.current.devices.filter(({ kind }) => kind === 'phone')
    const phone = paired.find(({ id }) => id === this.lastPhone) ?? paired[0]
    return phone ? this.connect(phone.id) : 'Aucun téléphone associé'
  }

  /** This very phone takes over, switched on and paired beforehand if need be. */
  bringPhone(which: keyof typeof phones) {
    const id = phones[which]
    this.setEnabled(true)
    this.admit(id)
    return this.connect(id)
  }

  disconnectPhone() {
    this.reconnectLeft = 0
    if (this.phone) this.disconnect(this.phone.id)
  }

  /** From the neighbourhood to the paired devices. */
  private admit(id: string) {
    const device = this.around.find(device => device.id === id)
    if (!device) return
    this.around = this.around.filter(other => other !== device)
    const { pairing, devices, found } = this.current
    this.update({
      pairing: pairing?.id === id ? null : pairing,
      devices: [...devices, { ...device, connected: false }],
      found: found.filter(other => other.id !== id),
    })
  }

  private startPairing({ id, name }: { id: string; name: string }) {
    if (this.current.pairing) return 'Une association est déjà en cours'
    this.pairingLeft = PAIRING_SECONDS
    this.update({ pairing: { id, name, code: pairingCode() } })
  }

  private update(change: Partial<Bluetooth>) {
    this.current = { ...this.current, ...change }
  }
}
