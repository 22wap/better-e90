import { readonly, ref, type Ref } from 'vue'
import { askStatus } from './relay'

export type Assistant = { open: Readonly<Ref<boolean>>; /** The voice button: starts listening, or puts an end to the exchange. */ toggle(): void }

const open = ref(false)

/** One for the whole screen. */
export const useAssistant = (): Assistant => ({ open: readonly(open), toggle: () => void (open.value = !open.value) })

export type AssistantState = 'checking' | 'ready' | 'notConfigured' | 'unreachable'

const status = ref<AssistantState>('checking')
const detail = ref<string | null>(null)

async function check() {
  status.value = 'checking'
  detail.value = null
  const answer = await askStatus()
  if (!answer) {
    status.value = 'unreachable'
    detail.value = 'Le relais de l’assistant est arrêté'
  } else if (answer.state === 'ready') {
    status.value = 'ready'
    detail.value = answer.model
  } else if (answer.state === 'notConfigured') {
    status.value = 'notConfigured'
    detail.value = 'Aucune clé n’est donnée au relais'
  } else {
    status.value = 'unreachable'
    detail.value = answer.state === 'offline' ? 'Pas de connexion à internet' : 'Le service refuse la clé ou le modèle'
  }
}

/** Whether the assistant could answer now. Nothing is asked before the first `check`. */
export const useAssistantStatus = () => ({ status: readonly(status), detail: readonly(detail), check: () => void check() })
