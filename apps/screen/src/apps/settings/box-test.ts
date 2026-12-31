import { computed, onScopeDispose, ref, type Ref } from 'vue'
import { useBox, useIgnition, type MissingSignals } from '../../car'
import type { LinkStatus } from '../../link/link'

export type Verdict = 'ok' | 'warning' | 'failed' | 'skipped'
export type Outcome = { verdict: Verdict; text: string }
export type TestLine = { label: string; state: 'waiting' | 'running' | Verdict; text: string | null }
export type TestStep = { label: string; run: () => Outcome | Promise<Outcome> }

const PINGS = 8
const SLOW_MS = 100
const STALE_SECONDS = 3
/** Each line takes long enough to be read. */
const LINE_MS = 280

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const ok = (text: string): Outcome => ({ verdict: 'ok', text })
const warning = (text: string): Outcome => ({ verdict: 'warning', text })
const failed = (text: string): Outcome => ({ verdict: 'failed', text })
const skipped = (text: string): Outcome => ({ verdict: 'skipped', text })

const linkOutcomes: Record<LinkStatus, Outcome> = {
  online: ok('Le boîtier répond'),
  connecting: failed('Le boîtier ne répond pas'),
  incompatible: failed('Autre version du protocole : boîtier ou écran à mettre à jour'),
}

const unitNames: Record<string, string> = {
  DDE: 'moteur',
  DSC: 'freins',
  KOMBI: 'compteur',
  JBE: 'boîtier électrique',
  FRM: 'éclairage',
  CAS: 'contact',
  IHKA: 'climatisation',
}

/** `times`: the answers, in ms, before the first that never came. */
export function judgeRoundTrip(times: readonly number[], asked: number): Outcome {
  if (!times.length) return failed('Aucune réponse')
  if (times.length < asked) return warning('Réponses perdues')
  const sorted = times.map(Math.ceil).sort((a, b) => a - b)
  const middle = sorted[sorted.length >> 1]!
  const text = `${middle} ms (de ${sorted[0]} à ${sorted.at(-1)})`
  return middle > SLOW_MS ? warning(`${text}, lent`) : ok(text)
}

export function judgeSignals(received: number, known: number, missing: readonly MissingSignals[]): Outcome {
  const text = `${received} sur ${known}`
  const faults = missing.find(({ silence }) => silence === 'fault')?.count ?? 0
  if (faults) return warning(`${text}, ${faults} ${faults > 1 ? 'manquants' : 'manquant'}`)
  if (received === known) return ok(text)
  // Never both: what is not fitted is only known with the ignition on, when nothing rests.
  const resting = missing.some(({ silence }) => silence !== 'notFitted')
  return ok(`${text}, les autres ${resting ? 'sont au repos' : 'ne sont pas installés'}`)
}

/** One line after the other. A failure leaves the rest untested: nothing they would say could be trusted. */
export async function runTest(
  steps: readonly TestStep[],
  show: (index: number, line: Partial<TestLine>) => void,
  beat: () => Promise<unknown>,
) {
  let broken = false
  for (const [index, step] of steps.entries()) {
    if (!broken) {
      show(index, { state: 'running' })
      await beat()
    }
    const { verdict, text }: Outcome = broken ? skipped('Non testé') : await step.run()
    show(index, { state: verdict, text })
    broken ||= verdict === 'failed'
  }
}

export function useBoxTest() {
  const box = useBox()
  const { awake, on } = useIgnition()

  /** The link may drop halfway: say so instead of blaming the car. */
  const online = (judge: () => Outcome) => () => (box.status.value === 'online' ? judge() : failed('Liaison perdue'))

  async function roundTrip() {
    const times: number[] = []
    for (let i = 0; i < PINGS; i++) {
      const time = await box.ping()
      if (time === null) break
      times.push(time)
    }
    return judgeRoundTrip(times, PINGS)
  }

  function diagnostic() {
    if (on.value === false || awake.value === false) return skipped('Au repos, contact coupé')
    const silent = box.silentUnits.value
    if (!silent.length) return ok(`${box.units.length} calculateurs répondent`)
    return silent.length === box.units.length
      ? warning('Aucun calculateur ne répond')
      : warning(`Sans réponse : ${silent.map(unit => unitNames[unit] ?? unit).join(', ')}`)
  }

  function freshness() {
    const seconds = box.silentFor()
    if (seconds === null) return warning('Aucune valeur reçue')
    const text = seconds < 1 ? 'Il y a moins d’une seconde' : `Il y a ${Math.floor(seconds)} s`
    return awake.value && seconds > STALE_SECONDS ? warning(text) : ok(text)
  }

  const steps: TestStep[] = [
    { label: 'Liaison', run: () => linkOutcomes[box.status.value] },
    { label: 'Aller-retour', run: roundTrip },
    { label: 'Voiture', run: online(() => (awake.value === null ? warning('Inconnu') : ok(awake.value ? 'Réveillée' : 'Endormie'))) },
    { label: 'Contact', run: online(() => (on.value === null && awake.value !== false ? warning('Inconnu') : ok(on.value ? 'Mis' : 'Coupé'))) },
    { label: 'Signaux', run: online(() => judgeSignals(box.received.value, box.known, box.missing.value)) },
    { label: 'Diagnostic', run: online(diagnostic) },
    { label: 'Dernière valeur', run: online(freshness) },
  ]

  const lines: Ref<TestLine[]> = ref(steps.map(({ label }) => ({ label, state: 'waiting', text: null })))
  let gone = false
  onScopeDispose(() => (gone = true))

  async function start() {
    lines.value = steps.map(({ label }) => ({ label, state: 'waiting', text: null }))
    await runTest(
      steps,
      (index, line) => gone || Object.assign(lines.value[index]!, line),
      () => pause(LINE_MS),
    )
  }

  return { lines, running: computed(() => lines.value.some(({ state }) => state === 'running')), start }
}
