import type { AssistantStatus } from '@e90/protocol'

/** OpenAI, or whatever speaks like it. `key` at null: not configured. */
export type Service = { url: string; key: string | null; model: string; transcriptionModel: string; voice: string }

const CHECK_TIMEOUT_MS = 4000

export const authorization = ({ key }: Service) => ({ authorization: `Bearer ${key}` })

/** Asks for nothing that is paid. */
export async function checkService(service: Service): Promise<AssistantStatus['state']> {
  if (!service.key) return 'notConfigured'
  try {
    const { ok } = await fetch(`${service.url}/models/${service.model}`, { headers: authorization(service), signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) })
    return ok ? 'ready' : 'refused'
  } catch {
    return 'offline'
  }
}
