import { createApp } from 'vue'
import App from './App.vue'
import { webSocketLink } from './car/adapters/websocket'
import { carKey, createCar } from './car/car'
import './style.css'

const url = new URLSearchParams(location.search).get('car') ?? `ws://${location.hostname}:4100/car`

createApp(App).provide(carKey, createCar(webSocketLink(url))).mount('#app')
