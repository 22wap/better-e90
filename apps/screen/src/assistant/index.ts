import { readonly, ref, type Ref } from 'vue'
import { usePreferences, type Preferences } from '../preferences/preferences'
import { isInstalled } from './onboard'
import { askStatus } from './relay'

export type Assistant = { open: Readonly<Ref<boolean>>; /** The voice button: starts listening, or puts an end to the exchange. */ toggle(): void }

const open = ref(false)

/** One for the whole screen. */
export const useAssistant = (): Assistant => ({ open: readonly(open), toggle: () => void (open.value = !open.value) })

export type AssistantState = 'checking' | 'ready' | 'onBoard' | 'notConfigured' | 'unreachable'

const status = ref<AssistantState>('checking')
const detail = ref<string | null>(null)

const faults = {
  notConfigured: 'Aucune clé n’est donnée au relais',
  offline: 'Pas de connexion à internet',
  refused: 'Le service refuse la clé ou le modèle',
}

async function askOnline(): Promise<[AssistantState, detail: string]> {
  const answer = await askStatus()
  if (!answer) return ['unreachable', 'Le relais de l’assistant est arrêté']
  if (answer.state !== 'ready') return [answer.state === 'notConfigured' ? 'notConfigured' : 'unreachable', faults[answer.state]]
  return ['ready', answer.transcriptionModel ? answer.model : 'Sans vos mots à l’écran : le service refuse le modèle qui les écrit']
}

async function check(engine: Preferences['assistantEngine']) {
  status.value = 'checking'
  detail.value = null
  if (engine !== 'onboard') {
    const [state, text] = await askOnline()
    if (state === 'ready' || engine === 'online' || !(await isInstalled())) return void ([status.value, detail.value] = [state, text])
    return void ([status.value, detail.value] = ['onBoard', text])
  }
  const installed = await isInstalled()
  ;[status.value, detail.value] = installed ? ['onBoard', 'Sans aucun réseau'] : ['unreachable', 'La dictée à bord n’est pas installée']
}

/** Whether the assistant could answer now, and who would. Nothing is asked before the first `check`. */
export const useAssistantStatus = () => {
  const preferences = usePreferences()
  return { status: readonly(status), detail: readonly(detail), check: () => void check(preferences.assistantEngine) }
}
