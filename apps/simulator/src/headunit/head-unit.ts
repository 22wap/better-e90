import type { CommandResult, DeviceCommandName, DeviceCommands, DeviceState, System } from '@e90/protocol'
import type { Engine } from '../engine/engine'
import type { HeadUnitAction } from '../server/control'
import { deviceArgumentsError, isDeviceCommand } from './arguments'
import { BluetoothAdapter } from './bluetooth'
import { Camera } from './camera'
import { Screen } from './display'
import { Player } from './player'
import { Positioning } from './position'
import { Projector } from './projection'
import { WifiAdapter } from './wifi'

/** What the head unit can tell of the car around it. */
export type Car = Pick<Engine, 'get'>

/** Returns nothing when done, or a short French reason. */
type Handlers = { [N in DeviceCommandName]: (args: DeviceCommands[N]) => string | void }

const system: System = { model: 'QCM6225 12,3″ (1920 × 720)', android: '15', storageFree: 183.6, storageTotal: 256 }

/** The Android head unit, played. It has its own life: resetting the car does not touch it. */
export class HeadUnit {
  private readonly position = new Positioning()
  private readonly player = new Player()
  private readonly bluetooth = new BluetoothAdapter()
  private readonly projection = new Projector()
  private readonly wifi = new WifiAdapter()
  private readonly display = new Screen()
  readonly camera = new Camera()
  private carAwake = false

  private readonly handlers: Handlers = {
    'media.play': () => this.player.play(),
    'media.pause': () => this.player.pause(),
    'media.next': () => this.player.next(),
    'media.previous': () => this.player.previous(),
    'media.seek': ({ elapsed }) => this.player.seek(elapsed),
    'bluetooth.setEnabled': ({ enabled }) => this.bluetooth.setEnabled(enabled),
    'bluetooth.setVisible': ({ visible }) => this.bluetooth.setVisible(visible),
    'bluetooth.search': () => this.bluetooth.search(),
    'bluetooth.pair': ({ id }) => this.bluetooth.pair(id),
    'bluetooth.answerPairing': ({ accept }) => this.bluetooth.answerPairing(accept),
    'bluetooth.connect': ({ id }) => this.bluetooth.connect(id),
    'bluetooth.disconnect': ({ id }) => this.bluetooth.disconnect(id),
    'bluetooth.forget': ({ id }) => this.bluetooth.forget(id),
    'projection.open': () => this.projection.show(),
    'projection.close': () => this.projection.hide(),
    'wifi.setEnabled': ({ enabled }) => this.wifi.setEnabled(enabled),
    'wifi.search': () => this.wifi.search(),
    'wifi.connect': ({ name, password }) => this.wifi.connect(name, password),
    'wifi.forget': ({ name }) => this.wifi.forget(name),
    'display.setBrightness': ({ brightness }) => this.display.setBrightness(brightness),
    'display.turn': ({ on }) => this.display.turn(on),
    'position.followRoute': ({ points }) => this.position.followRoute(points),
  }

  constructor() {
    this.followPhone()
  }

  /** Topics are replaced when they change, never modified. */
  get state(): DeviceState {
    return {
      position: this.position.current,
      media: this.player.current,
      bluetooth: this.bluetooth.current,
      projection: this.projection.current,
      wifi: this.wifi.current,
      display: this.display.current,
      system,
      rearCamera: this.camera.current,
    }
  }

  get satellites() {
    return this.position.satellites
  }

  get followingRoute() {
    return this.position.followingRoute
  }

  step(dt: number, car: Car) {
    this.position.step(dt, car)
    this.bluetooth.step(dt)
    this.wifi.step(dt)
    this.display.step(dt, car)
    this.followCar(car.get('power.awake'))
    this.followPhone()
    this.player.step(dt)
  }

  command(name: string, args: unknown): CommandResult {
    if (!isDeviceCommand(name)) return { ok: false, reason: 'unknownCommand', detail: name }
    const invalid = deviceArgumentsError(name, args)
    if (invalid) return { ok: false, reason: 'invalidArguments', detail: invalid }
    const refusal = this.handlers[name](args as never)
    this.followPhone()
    return refusal ? { ok: false, reason: 'unavailable', detail: refusal } : { ok: true }
  }

  /** From the panel. Returns the reason when it cannot be done. */
  act(action: HeadUnitAction) {
    const refusal = this.perform(action)
    this.followPhone()
    return refusal
  }

  private perform(action: HeadUnitAction): string | void {
    switch (action.do) {
      case 'power':
        return this.display.turn(action.on)
      case 'media':
        return this.player[action.press]()
      case 'phone':
        if (action.event === 'ask') return this.bluetooth.receivePairing()
        if (action.event === 'connect') return action.which ? this.bluetooth.bringPhone(action.which) : this.bluetooth.connectPhone()
        return this.bluetooth.disconnectPhone()
      case 'projection':
        return action.open ? this.projection.show() : this.projection.hide()
      case 'satellites':
        return this.position.setSatellites(action.visible)
      case 'camera':
        return this.camera.plug(action.plugged, action.frozen)
      case 'moveTo':
        return this.position.moveTo([action.longitude, action.latitude], action.road)
    }
  }

  /** Asleep, the car feeds nothing any more: the music stops. */
  private followCar(awake: boolean) {
    if (this.carAwake && !awake) this.player.pause()
    this.carAwake = awake
  }

  private followPhone() {
    const { phone } = this.bluetooth
    this.player.follow(phone?.name ?? null)
    this.projection.follow(phone?.id ?? null)
  }
}
