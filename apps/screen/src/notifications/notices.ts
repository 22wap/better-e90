import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useDoors, useIgnition, useWindows, type WindowName } from '../car'
import { useBluetooth, useDevice, useMedia } from '../device'
import { useNavigation } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { useCountedAlerts } from './alerts'
import { describeOpen, openingNames, windowNames } from './openings'
import { createQueue, type Notice } from './queue'

/** A window resting a hair below its seal is closed. */
const OPEN_FROM = 3
const SHORT = 6
const LONG = 10
const MINUTE = 60

const event = (id: string, text: string): Notice => ({ id, severity: 'info', text, lasting: SHORT, silence: MINUTE })

function useOpenNotice() {
  const { movement } = useStage()
  const { terminal, on } = useIgnition()
  const { open } = useDoors()
  const windows = useWindows()

  /** Between switching the ignition off and the car falling asleep. */
  const leaving = ref(false)
  watch(terminal, (_, before) => (leaving.value = terminal.value !== null && !on.value && (leaving.value || before === 'on')))

  return computed<Notice | null>(() => {
    if (movement.value === 'rolling' && open.value.length) {
      const bonnet = open.value.includes('bonnet')
      const names = open.value.toSorted((a, b) => Number(b === 'bonnet') - Number(a === 'bonnet')).map(name => openingNames[name])
      return { id: 'openings', severity: bonnet ? 'stop' : 'warning', text: describeOpen(names), lasting: null, silence: 0 }
    }
    const lowered = leaving.value ? (Object.keys(windowNames) as WindowName[]).filter(name => (windows[name].value ?? 0) >= OPEN_FROM) : []
    if (!lowered.length) return null
    return { id: 'windows', severity: 'warning', text: describeOpen(lowered.map(name => windowNames[name])), lasting: LONG, silence: 0 }
  })
}

function useAlertNotices() {
  const alerts = useCountedAlerts()
  return computed(() =>
    alerts.value.map(({ number, label, severity }): Notice => {
      const lasting = { stop: null, warning: LONG, info: SHORT }[severity]
      return { id: `alert ${number}`, severity, text: label ?? `Alerte n° ${number}`, lasting, silence: severity === 'stop' ? 0 : 10 * MINUTE }
    }),
  )
}

/** What the notification stack shows right now. */
export function useNotices() {
  const preferences = usePreferences()
  const { revealed, app } = useStage()
  const queue = createQueue()
  const visible = shallowRef<readonly Notice[]>([])
  const seconds = () => performance.now() / 1000
  let timer: ReturnType<typeof setTimeout> | undefined

  function refresh() {
    const now = seconds()
    visible.value = queue.visible(now)
    clearTimeout(timer)
    const wait = queue.nextEnd(now) - now
    if (wait < Infinity) timer = setTimeout(refresh, wait * 1000 + 1)
  }
  onScopeDispose(() => clearTimeout(timer))

  function push(notice: Notice) {
    if (!revealed.value) return
    queue.push(notice, seconds())
    refresh()
  }

  const opening = useOpenNotice()
  const alerts = useAlertNotices()
  watch(
    () => {
      if (!revealed.value) return []
      return [...(preferences.notifyOpenings && opening.value ? [opening.value] : []), ...(preferences.notifyAlerts ? alerts.value : [])]
    },
    notices => {
      queue.sync(notices, seconds())
      refresh()
    },
    { immediate: true },
  )

  const { status } = useDevice()
  const { bluetooth, phone } = useBluetooth()
  const { media } = useMedia()
  // The first state after a silence says how things are, not that they changed.
  watch([bluetooth, phone], ([, now], [known, before]) => {
    if (known && now && now.id !== before?.id) push(event('phone', `${now.name} connecté`))
  })
  watch(media, (now, before) => {
    if (before?.playing && !now && status.value === 'online') push(event('media', `Musique interrompue : ${before.source.name}`))
  })

  const { status: guidance, destination } = useNavigation()
  // The guidance panel says it too: only needed when an app hides it.
  watch(guidance, now => {
    if (now === 'arrived' && app.value && app.value !== 'map') push(event('arrival', `Vous êtes arrivé : ${destination.value!.name}`))
  })

  return {
    visible,
    dismiss(id: string) {
      queue.dismiss(id, seconds())
      refresh()
    },
  }
}
