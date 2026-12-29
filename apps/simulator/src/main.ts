import { readdir } from 'node:fs/promises'
import type { Scenario } from './scenario/scenario'
import { startServer } from './server/server'

const folder = new URL('../scenarios/', import.meta.url)
const files = (await readdir(folder)).filter(file => file.endsWith('.json')).sort()
const scenarios = Object.fromEntries(
  await Promise.all(files.map(async file => [file.slice(0, -5), (await Bun.file(new URL(file, folder)).json()) as Scenario] as const)),
)

const { port } = startServer(Number(process.env.SIMULATOR_PORT ?? 4100), scenarios, process.env.HOST)
console.log(`Voiture simulée : ws://localhost:${port}/car (écran), ws://localhost:${port}/control (panneau)`)
