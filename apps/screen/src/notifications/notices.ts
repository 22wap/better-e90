import type { CheckControlSeverity } from '@e90/protocol'
import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useIgnition, useWindows, type WindowName } from '../car'
import { useBluetooth, useDevice, useMedia } from '../device'
import { useNavigation } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { useCountedAlerts } from './alerts'
import { describeOpen, openingNames, useOpenings, windowNames } from './openings'
import { createQueue, type Notice } from './queue'
import { useTelltales, type Telltale } from './telltales'

/** A window resting a hair below its seal is closed. */
const OPEN_FROM = 3
const SHORT = 6
const LONG = 10
const MINUTE = 60

const event = (id: string, text: string): Notice => ({ id, severity: 'info', text, lasting: SHORT, silence: MINUTE })

/** What was left open, told between switching the ignition off and the car falling asleep. */
function useWindowNotice() {
  const { terminal, on } = useIgnition()
  const windows = useWindows()

  const leaving = ref(false)
  watch(terminal, (_, before) => (leaving.value = terminal.value !== null && !on.value && (leaving.value || before === 'on')))

  return computed<Notice | null>(() => {
    const lowered = leaving.value ? (Object.keys(windowNames) as WindowName[]).filter(name => (windows[name].value ?? 0) >= OPEN_FROM) : []
    if (!lowered.length) return null
    return { id: 'windows', severity: 'warning', text: describeOpen(lowered.map(name => windowNames[name])), lasting: LONG, silence: 0 }
  })
}

/** What holds: told once, then left to its telltale. An order to stop stays wherever its telltale is not on screen. */
function useStandingNotices(telltales: Ref<readonly Telltale[]>, telltalesShown: Ref<boolean>) {
  const preferences = usePreferences()
  const { movement } = useStage()
  const open = useOpenings()
  const window = useWindowNotice()
  const alerts = useCountedAlerts()

  function tell(id: string, severity: CheckControlSeverity, text: string): Notice {
    const lasting = { stop: telltalesShown.value ? LONG : null, warning: LONG, info: SHORT }[severity]
    return { id, severity, text, lasting, silence: severity === 'stop' ? 0 : 10 * MINUTE }
  }

  /** At a standstill nothing is wrong with a door, a belt or the handbrake: the telltale is enough. */
  const onlyRolling = computed(() => {
    if (movement.value !== 'rolling') return { openings: [], others: [] }
    const lit = new Map(telltales.value.map(telltale => [telltale.id, telltale]))
    // The identifier says which ones: one more door is news.
    const names = open.value.toSorted((a, b) => Number(b === 'bonnet') - Number(a === 'bonnet')).map(name => openingNames[name])
    const severity = lit.has('bonnet') || lit.has('doors') ? 'stop' : 'warning'
    const belt = lit.get('belt')
    return {
      openings: names.length ? [tell(`open ${names}`, severity, describeOpen(names))] : [],
      others: [
        ...(belt ? [tell(belt.label, belt.severity, `${belt.label} non ${belt.label === 'Ceintures' ? 'attachées' : 'attachée'}`)] : []),
        ...(lit.has('handbrake') ? [tell('handbrake', 'stop', 'Desserrer le frein à main')] : []),
      ],
    }
  })

  return computed(() => [
    ...(preferences.notifyOpenings ? [...onlyRolling.value.openings, ...(window.value ? [window.value] : [])] : []),
    ...(preferences.notifyAlerts
      ? [
          ...onlyRolling.value.others,
          ...alerts.value.map(({ number, label, severity }) => tell(`alert ${number}`, severity, label ?? `Alerte n° ${number}`)),
        ]
      : []),
  ])
}

/** What the notification stack shows right now. */
export function useNotices() {
  const { homeSeen, revealed, app, mode } = useStage()
  const telltales = useTelltales()
  const telltalesShown = computed(() => homeSeen.value && mode.value !== 'plan')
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

  const standing = useStandingNotices(telltales, telltalesShown)
  watch(
    () => (revealed.value ? standing.value : []),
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
    if (now === 'arrived' && app.value) push(event('arrival', `Vous êtes arrivé : ${destination.value!.name}`))
  })

  return {
    visible,
    /** The row of telltales is there: leave it its place. */
    belowTelltales: computed(() => telltalesShown.value && telltales.value.length > 0),
    dismiss(id: string) {
      queue.dismiss(id)
      refresh()
    },
  }
}
