<script setup lang="ts">
import { Camera, Diamond, EllipsisVertical, TrafficCone, X } from 'lucide-vue-next'
import { computed, ref, watch, type Component } from 'vue'
import { useSpeed } from '../car'
import { distanceBefore, roundDistance } from '../navigation/format'
import { usePreferences } from '../preferences/preferences'
import { useDangers, type DangerKind } from '.'

/** km/h above the limit before saying so: a foot is never perfectly still. */
const TOLERANCE = 2
/** Milliseconds inside a zone, below its limit, after which the sign alone remains: a zone may last for minutes. */
const CALM_AFTER_MS = 4000

const kinds: Record<DangerKind, { name: string; icon: Component }> = {
  fixed: { name: 'Radar fixe', icon: Camera },
  average: { name: 'Radar tronçon', icon: Camera },
  redLight: { name: 'Radar feu rouge', icon: EllipsisVertical },
  crossing: { name: 'Radar passage à niveau', icon: X },
  lane: { name: 'Radar voie réservée', icon: Diamond },
  mobile: { name: 'Radar de chantier', icon: TrafficCone },
}

const { notice } = useDangers()
const { displayed: speed } = useSpeed()
const preferences = usePreferences()

const exact = computed(() => preferences.dangerZones === 'exact')
const kind = computed(() => notice.value && kinds[notice.value.danger.kind])
const inside = computed(() => notice.value!.before === 0)
const distance = computed(() => {
  const { before, left } = notice.value!
  return inside.value && !exact.value ? roundDistance(left) : distanceBefore(before)
})
/** What is left of the approach, then of the zone. */
const share = computed(() => {
  const { before, left, warnedFrom, danger } = notice.value!
  return inside.value ? left / (danger.before + danger.after) : before / warnedFrom
})

const over = ref(false)
watch([speed, notice], () => {
  const limit = notice.value?.danger.limit
  if (speed.value === null || !limit) over.value = false
  else over.value = speed.value > limit + (over.value ? 0 : TOLERANCE)
})

const calm = ref(false)
watch(
  () => notice.value !== null && inside.value && !over.value,
  (told, _, onCleanup) => {
    calm.value = false
    if (!told) return
    const timer = setTimeout(() => (calm.value = true), CALM_AFTER_MS)
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
</script>

<template>
  <div class="place">
    <Transition name="danger">
      <section v-if="notice" :key="String(calm)" class="danger" :class="{ over, calm }" role="status">
        <div class="sign">
          <template v-if="notice.danger.limit">{{ notice.danger.limit }}</template>
          <component :is="kind!.icon" v-else-if="exact" :size="36" :stroke-width="2" aria-hidden="true" />
          <template v-else>!</template>
        </div>
        <template v-if="!calm">
          <p class="name">{{ exact ? kind!.name : 'Zone de danger' }}</p>
          <p v-if="distance" class="distance">
            <span v-if="inside" class="still">encore</span>{{ distance.value }}<span class="unit">{{ distance.unit }}</span>
          </p>
          <div class="track"><div class="rest" :style="{ transform: `scaleX(${share})` }" /></div>
        </template>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.place {
  position: relative;
}
/* One takes the place of the other: neither pushes it. */
.danger {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  height: 112px;
  padding: 0 var(--space-3);
  border-radius: var(--radius);
  background: rgb(12 13 14 / 0.94);
  overflow: hidden;
}
.sign {
  display: grid;
  flex: none;
  place-items: center;
  width: 76px;
  height: 76px;
  border: 7px solid var(--red);
  border-radius: 50%;
  font-size: 34px;
  font-weight: 600;
  line-height: 1;
}
.name {
  flex: 1;
  font-size: 30px;
}
.distance {
  font-size: var(--type-title);
  font-weight: 600;
  white-space: nowrap;
}
.unit {
  margin-left: 6px;
  font-size: 28px;
  font-weight: 500;
}
.still {
  margin-right: 10px;
  color: var(--text-dim);
  font-size: var(--type-body);
  font-weight: 400;
}
.track {
  position: absolute;
  inset: auto var(--space-3) 0;
  height: 4px;
  background: var(--line);
}
.rest {
  height: 100%;
  background: var(--text-dim);
  transform-origin: left;
}

/* What is worth keeping an eye on, and nothing more. */
.calm {
  right: auto;
  height: 88px;
}
.calm .sign {
  width: 60px;
  height: 60px;
  border-width: 5px;
  font-size: 27px;
}

/* Too fast: the whole notice turns red. Nothing blinks, nothing moves. */
.over {
  background: #9c2019;
}
.over .sign {
  border-color: var(--text);
}
.over .still {
  color: inherit;
}
.over .track {
  background: rgb(0 0 0 / 0.3);
}
.over .rest {
  background: var(--text);
}

.danger-enter-active,
.danger-leave-active {
  transition:
    opacity var(--calm) ease-out,
    transform var(--calm) var(--ease-out);
}
.danger-enter-from,
.danger-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}
</style>
