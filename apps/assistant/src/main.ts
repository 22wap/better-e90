import { ASSISTANT_PORT } from '@e90/protocol'
import { homedir } from 'node:os'
import { readKey } from './key'
import { startRelay } from './relay'

const { env } = process
const keyFile = env.OPENAI_API_KEY_FILE ?? `${homedir()}/.config/e90-cockpit/openai.env`
const key = env.OPENAI_API_KEY || (await readKey(keyFile))

const { port } = startRelay({
  port: Number(env.ASSISTANT_PORT ?? ASSISTANT_PORT),
  hosts: env.ASSISTANT_HOSTS?.split(',') ?? [],
  service: {
    url: 'https://api.openai.com/v1',
    key,
    model: env.ASSISTANT_MODEL ?? 'gpt-realtime-1.5',
    transcriptionModel: env.ASSISTANT_TRANSCRIPTION_MODEL ?? 'gpt-4o-mini-transcribe',
    voice: env.ASSISTANT_VOICE ?? 'marin',
  },
})
console.log(`Assistant : ws://localhost:${port}/exchange${key ? '' : ' (sans clé : OPENAI_API_KEY ou OPENAI_API_KEY_FILE)'}`)
