import { computed, ref } from 'vue'
import { useMedia } from '../device'

/** The music keeps quiet while the driver and the assistant speak, and comes back by itself. */
export function useMusic() {
  const { media, playing, toggle, next, previous } = useMedia()
  const held = ref(false)

  return {
    media,
    /** As the driver sees it: held is still playing. */
    playing: computed(() => playing.value || held.value),
    hold() {
      if (!playing.value) return
      held.value = true
      void toggle()
    },
    release() {
      if (held.value && !playing.value) void toggle()
      held.value = false
    },
    /** `quiet`: an exchange is being spoken, the music comes when it is over. */
    play(quiet: boolean) {
      if (quiet) held.value = true
      else if (!playing.value) void toggle()
    },
    pause() {
      if (playing.value) void toggle()
      held.value = false
    },
    next: () => void next(),
    previous: () => void previous(),
  }
}

export type Music = ReturnType<typeof useMusic>
