import type { CarMessage, DeviceMessage } from '@e90/protocol'
import { createApp } from 'vue'
import App from './App.vue'
import { carKey, createCar } from './car/car'
import { createDevice, deviceKey } from './device/device'
import { webSocketLink } from './link/websocket'
import { createSession, spotifySessionKey } from './spotify/session'
import './style.css'

const HEAD_UNIT_WAIT_MS = 1500

// First: on the way back from Spotify, it puts back the address read below.
const spotifySession = createSession()

const parameters = new URLSearchParams(location.search)
const address = (name: 'car' | 'device') => parameters.get(name) ?? `ws://${location.hostname}:4100/${name}`

const car = createCar(webSocketLink(address('car'), (message: Extract<CarMessage, { type: 'signals' }>) => message.values))
const device = createDevice(webSocketLink(address('device'), (message: Extract<DeviceMessage, { type: 'state' }>) => message.state))

// Without this the starting animation could flash on a head unit whose display is off.
await Promise.race([device.ready, new Promise(resolve => setTimeout(resolve, HEAD_UNIT_WAIT_MS))])

createApp(App).provide(carKey, car).provide(deviceKey, device).provide(spotifySessionKey, spotifySession).mount('#app')
