import { onScopeDispose, watch } from 'vue'
import { useHandbrake, useIgnition, useParkingSensors, useReverse, useSpeed } from '../car'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { playBeep } from './beeper'
import { createBeeps } from './beeps'

/** Beeps as something comes near. Use it once. */
export function useBeeps() {
  const { rear, front } = useParkingSensors()
  const { engaged: reverse } = useReverse()
  const { engaged: handbrake } = useHandbrake()
  const { speed, direction } = useSpeed()
  const { on: ignition } = useIgnition()
  const { parking } = useStage()
  const preferences = usePreferences()
  const beeps = createBeeps()
  let later: ReturnType<typeof setTimeout> | undefined

  function listen() {
    clearTimeout(later)
    const { beep, again } = beeps.update(
      {
        rear: rear.map(({ value }) => value),
        front: front.map(({ value }) => value),
        // Out of gear on a slope, a car also goes backwards.
        backwards: reverse.value === true || direction.value === 'backward',
        speed: speed.value,
        handbrake: handbrake.value,
        ignition: ignition.value,
        view: parking.value,
      },
      performance.now() / 1000,
    )
    playBeep(preferences.parkingBeeps ? beep : null, preferences.parkingVolume)
    if (again !== null) later = setTimeout(listen, Math.ceil(again * 1000))
  }

  watch([...rear, ...front, reverse, handbrake, speed, direction, ignition, parking, () => preferences.parkingBeeps, () => preferences.parkingVolume], listen, { immediate: true })
  onScopeDispose(() => {
    clearTimeout(later)
    playBeep(null, preferences.parkingVolume)
  })
}
