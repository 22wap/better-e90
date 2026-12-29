<script setup lang="ts">
import type { CommandResult } from '@e90/protocol'
import { onBeforeUnmount } from 'vue'
import { DASH } from './format'
import { useAction } from './use-action'

const {
  active = undefined,
  action,
  release,
} = defineProps<{
  label: string
  /** For a button that switches something: whether it is on now. */
  active?: boolean | null
  action: () => Promise<CommandResult>
  /** Makes it a button to hold: `action` starts on touch, this runs when the finger leaves. */
  release?: (heldMs: number) => Promise<CommandResult> | undefined
}>()

const { running, refusal, run } = useAction()
let heldSince: number | null = null

function click() {
  if (!release && !running.value) run(action())
}

function hold(event: PointerEvent) {
  if (!release) return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  heldSince = event.timeStamp
  run(action())
}

/** `at` is when the finger left, not when a busy page gets to know it. */
function letGo(at: number) {
  if (heldSince === null) return
  const command = release?.(at - heldSince)
  heldSince = null
  if (command) run(command)
}

// The page may be changed from the console while a finger is still down.
onBeforeUnmount(() => letGo(performance.now()))
</script>

<template>
  <button
    type="button"
    :class="{ on: active, busy: running, refused: refusal }"
    :aria-busy="running > 0"
    :aria-pressed="active ?? undefined"
    @click="click"
    @pointerdown="hold"
    @pointerup="letGo($event.timeStamp)"
    @pointercancel="letGo($event.timeStamp)"
    @contextmenu.prevent
  >
    <span class="text">{{ refusal ?? label }}</span>
    <span v-if="active !== undefined && !refusal" class="switch" :class="{ unknown: active === null }">{{ active === null ? DASH : '' }}</span>
  </button>
</template>

<style scoped>
button {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 64px;
  height: 64px;
  padding: 0 14px;
  border: 2px solid transparent;
  border-radius: 6px;
  background: var(--button);
  font-size: 23px;
  line-height: 1.1;
  text-align: left;
}
button:active {
  border-color: var(--amber);
}
.text {
  flex: 1;
}
/* A lamp set in the button: lit when on. */
.switch {
  flex: none;
  width: 8px;
  height: 32px;
  border-radius: 4px;
  background: #54585f;
}
.on {
  background: var(--button-on);
}
.on .switch {
  background: var(--amber);
}
.unknown {
  width: auto;
  height: auto;
  background: none;
}
.text::first-letter {
  text-transform: uppercase;
}
/* Late enough not to flash when the car answers at once. */
.busy {
  border-color: var(--amber);
  color: var(--text-dim);
  transition:
    border-color 0s 0.15s,
    color 0s 0.15s;
}
/* The longest reasons take three lines. */
.refused {
  padding: 0 10px;
  border-color: var(--red);
  font-size: 20px;
  line-height: 1;
}
</style>
