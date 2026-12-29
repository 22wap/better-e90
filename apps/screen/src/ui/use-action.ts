import type { CommandRefusal, CommandResult } from '@e90/protocol'
import { onScopeDispose, ref } from 'vue'

const REFUSAL_MS = 4000

const refusalTexts: Record<CommandRefusal, string> = {
  moving: 'Refusé : la voiture roule',
  unavailable: 'Refusé par la voiture',
  offline: 'Pas de liaison',
  unknownCommand: 'Commande inconnue',
  invalidArguments: 'Commande invalide',
}

/** What one control shows about its own commands. `refusal` goes away by itself. */
export function useAction() {
  const running = ref(0)
  const refusal = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  onScopeDispose(() => clearTimeout(timer))

  async function run(command: Promise<CommandResult>) {
    running.value++
    const result = await command
    running.value--
    clearTimeout(timer)
    // Only the car knows why something is unavailable, and says it in French.
    refusal.value = result.ok ? null : (result.reason === 'unavailable' && result.detail) || refusalTexts[result.reason]
    if (!result.ok) timer = setTimeout(() => (refusal.value = null), REFUSAL_MS)
    return result
  }

  return { running, refusal, run }
}
