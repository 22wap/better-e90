<script setup lang="ts">
import { ArrowBigDown, ArrowBigUp, Diamond, Minus, Phone, Plus, Sparkle, Speech } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { ButtonName } from '../../../preferences/preferences'
import ActionLabel from './ActionLabel.vue'
import type { Choice } from './button-actions'

type WheelButtonName = Extract<ButtonName, `wheel${string}`>
defineProps<{ describe: (button: ButtonName) => Choice; names: Record<ButtonName, string> }>()
const emit = defineEmits<{ choose: [button: ButtonName] }>()

/** The keys of the left pad, in its own leaning axes: the right one is its mirror image. */
const KEY = 82
const places = { outerTop: [8, 8], innerTop: [96, 8], outerBottom: [8, 96], innerBottom: [96, 96] } as const
const LEAN = { x: -0.2, y: -0.16 }
const PAD = { x: 330, y: 92 }

type Key = { side: 'left' | 'right'; place: keyof typeof places; icon: Component; name?: WheelButtonName }
/** Those without a name belong to the car. */
const keys: Key[] = [
  { side: 'left', place: 'innerTop', icon: Speech, name: 'wheelVoice' },
  { side: 'left', place: 'innerBottom', icon: Phone, name: 'wheelPhone' },
  { side: 'left', place: 'outerTop', icon: Plus },
  { side: 'left', place: 'outerBottom', icon: Minus },
  { side: 'right', place: 'outerTop', icon: ArrowBigUp, name: 'wheelNext' },
  { side: 'right', place: 'outerBottom', icon: ArrowBigDown, name: 'wheelPrevious' },
  { side: 'right', place: 'innerTop', icon: Diamond },
  { side: 'right', place: 'innerBottom', icon: Sparkle },
]

function middle({ side, place }: Key) {
  const [u, v] = places[place].map(at => at + KEY / 2) as [number, number]
  const x = PAD.x + u + LEAN.x * v
  return { x: side === 'left' ? x : 1320 - x, y: PAD.y + v + LEAN.y * u }
}

const callouts: { name: WheelButtonName; at: string }[] = [
  { name: 'wheelVoice', at: 'top left' },
  { name: 'wheelPhone', at: 'bottom left' },
  { name: 'wheelNext', at: 'top right' },
  { name: 'wheelPrevious', at: 'bottom right' },
]
</script>

<!-- What the driver has in front of them: the hub, the rim and the two pads of an E90 wheel. -->
<template>
  <div class="wheel">
    <svg viewBox="0 0 1320 340" width="1320" height="340">
      <g class="outline">
        <path d="M277 0 A430 430 0 0 0 256 340 M316 0 A392 392 0 0 0 296 340" />
        <path d="M1043 0 A430 430 0 0 1 1064 340 M1004 0 A392 392 0 0 1 1024 340" />
        <path d="M566 340 C536 250 526 170 534 90 Q538 54 574 44 Q660 24 746 44 Q782 54 786 90 C794 170 784 250 754 340" />
        <circle cx="660" cy="166" r="44" />
      </g>
      <g class="leader">
        <path d="M436 58 V42 H236" />
        <path d="M416 252 V298 H236" />
        <path d="M236 176 H302" />
        <path d="M978 72 V42 H1084" />
        <path d="M998 268 V298 H1084" />
      </g>
      <g v-for="side in ['left', 'right']" :key="side" :transform="side === 'right' ? 'translate(1320 0) scale(-1 1)' : undefined">
        <rect class="pad" width="186" height="186" rx="20" :transform="`matrix(1 ${LEAN.y} ${LEAN.x} 1 ${PAD.x} ${PAD.y})`" />
      </g>
      <g
        v-for="key in keys"
        :key="key.side + key.place"
        :class="key.name ? 'key' : 'foreign'"
        :role="key.name && 'button'"
        :aria-label="key.name && names[key.name]"
        @click="key.name && emit('choose', key.name)"
      >
        <g :transform="key.side === 'right' ? 'translate(1320 0) scale(-1 1)' : undefined">
          <rect
            :x="places[key.place][0]"
            :y="places[key.place][1]"
            :width="KEY"
            :height="KEY"
            rx="12"
            :transform="`matrix(1 ${LEAN.y} ${LEAN.x} 1 ${PAD.x} ${PAD.y})`"
          />
        </g>
        <component :is="key.icon" :x="middle(key).x - 17" :y="middle(key).y - 17" :size="34" :stroke-width="1.75" />
      </g>
    </svg>
    <button v-for="{ name, at } in callouts" :key="name" type="button" class="callout" :class="at" @click="emit('choose', name)">
      <span class="name">{{ names[name] }}</span>
      <ActionLabel :choice="describe(name)" />
    </button>
    <p class="callout left middle"><span class="name">Volume</span><span class="name">Reste à la voiture</span></p>
  </div>
</template>

<style scoped>
.wheel {
  position: relative;
  width: 1320px;
  height: 340px;
}
svg {
  display: block;
  fill: none;
}
.outline {
  stroke: #3a3d42;
  stroke-width: 1.5;
}
.leader {
  stroke: var(--text-dim);
}
.pad {
  fill: var(--panel);
  stroke: #3a3d42;
  stroke-width: 1.5;
}
.key > g > rect {
  fill: var(--button);
}
.key:active {
  color: var(--amber);
}
.foreign {
  color: #5c5f63;
}
.callout {
  position: absolute;
  width: 224px;
  height: 84px;
  padding: 0;
  text-align: left;
}
.name {
  display: block;
  font-size: var(--type-caption);
  color: var(--text-dim);
}
.top {
  top: 0;
}
.bottom {
  bottom: 0;
}
.middle {
  top: 150px;
  height: auto;
}
.left {
  left: 0;
}
.right {
  right: 0;
}
</style>
