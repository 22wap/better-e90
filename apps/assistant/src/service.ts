import type { AssistantStatus } from '@e90/protocol'

/** OpenAI, or whatever speaks like it. `key` at null: not configured. */
export type Service = {
  url: string
  key: string | null
  model: string
  /** The best one first. One the service no longer has is taken out. */
  transcriptionModels: string[]
  voice: string
}

const CHECK_TIMEOUT_MS = 4000
/** The key or the model is wrong. Anything else is an outage: it says nothing about them. */
const REFUSALS = [401, 403, 404]

export const authorization = ({ key }: Service) => ({ authorization: `Bearer ${key}` })

export function giveUpOn(service: Service, transcriptionModel: string) {
  const at = service.transcriptionModels.indexOf(transcriptionModel)
  if (at < 0) return
  service.transcriptionModels.splice(at, 1)
  console.warn(`Le service n’a plus le modèle ${transcriptionModel}`)
}

/** Asks for nothing that is paid. */
async function checkModel(service: Service, model: string) {
  try {
    const { ok, status } = await fetch(`${service.url}/models/${model}`, { headers: authorization(service), signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) })
    return ok ? 'ready' : REFUSALS.includes(status) ? 'refused' : 'offline'
  } catch {
    return 'offline'
  }
}

export async function checkService(service: Service): Promise<AssistantStatus['state']> {
  return service.key ? checkModel(service, service.model) : 'notConfigured'
}

/** With the model that will write the words of the driver. */
export async function describeService(service: Service): Promise<AssistantStatus> {
  const state = await checkService(service)
  if (state === 'ready')
    for (const model of [...service.transcriptionModels]) {
      if ((await checkModel(service, model)) !== 'refused') break
      giveUpOn(service, model)
    }
  return { state, model: service.model, transcriptionModel: service.transcriptionModels[0] ?? null }
}
