import { computed, onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import { useNavigation } from '.'
import { useAssistant } from '../assistant'
import { useDoors, useIgnition } from '../car'
import { useProjection } from '../device'
import { useStage } from '../stage/stage'
import { createStartQuestion, type ProposalInput, type Proposal, type Usual } from './trip-proposal'

/** How long the card says what was just done. */
export const CONFIRMED_MS = 2500

type Needs = {
  way: Readonly<Ref<Usual | null | undefined>>
  startsAlone: Readonly<Ref<boolean>>
  /** Nothing else to wait for before asking. */
  ready: Readonly<Ref<boolean>>
  accept(to: Usual): void
  /** Asked, or not any more. */
  changed(proposal: Proposal | null): void
}

/** A question of `createStartQuestion`, on the card beside the car or along the road. */
export function useStartQuestion({ way, startsAlone, ready, accept, changed }: Needs) {
  const { destination } = useNavigation()
  const { on } = useIgnition()
  const { boot, rearRight } = useDoors()
  const { shown: phoneOnTop } = useProjection()
  const { open: assistantOpen } = useAssistant()
  const { phase, mode, movement } = useStage()

  const proposal = shallowRef<Proposal | null>(null)
  const machine = createStartQuestion(accept)
  let runsOut: ReturnType<typeof setTimeout> | undefined

  /** At a standstill, these two open where the card stands. And whoever loads the car is not leaving yet. */
  const clear = computed(() => mode.value === 'drive' || (boot.value !== true && rearRight.value !== true))

  const input = (): ProposalInput => ({
    ignition: on.value,
    parked: movement.value === 'parked',
    visible: ready.value && phase.value === 'home' && mode.value !== 'plan' && clear.value && !phoneOnTop.value && !assistantOpen.value,
    guided: destination.value !== null,
    way: way.value,
    startsAlone: startsAlone.value,
  })

  function show(next: Proposal | null) {
    if (next === proposal.value) return
    clearTimeout(runsOut)
    proposal.value = next
    changed(next)
    if (next) runsOut = setTimeout(() => update(next.until), next.until - performance.now())
  }
  const update = (now: number) => show(machine.update(input(), now))

  watch(() => Object.values(input()), () => update(performance.now()), { immediate: true })
  onScopeDispose(() => show(null))

  return {
    proposal,
    clear,
    accept() {
      machine.accept()
      show(null)
    },
    refuse() {
      machine.refuse()
      show(null)
    },
  }
}
