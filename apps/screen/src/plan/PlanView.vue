<script setup lang="ts">
import { Search } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useClock } from '../car'
import { useMapControl } from '../map/map-control'
import { useNavigation, type Place } from '../navigation'
import { formatClock, formatDistance, travelTime } from '../navigation/format'
import ManeuverIcon from '../navigation/ManeuverIcon.vue'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import BaseButton from '../ui/BaseButton.vue'
import PanelHead from './PanelHead.vue'
import PlaceList from './PlaceList.vue'
import PlaceSearch from './PlaceSearch.vue'

const navigation = useNavigation()
const { status, destination, previewed, route, progress } = navigation
const map = useMapControl()
const stage = useStage()
const preferences = usePreferences()
const { now } = useClock()

/** What the place being typed is for. */
const searching = ref<'trip' | 'home' | 'work' | null>(null)
const placeholders = { trip: 'Où allons-nous ?', home: 'Adresse du domicile', work: 'Adresse du travail' }

function pick(place: Place) {
  if (searching.value === 'home' || searching.value === 'work') preferences[searching.value] = place
  searching.value = null
  navigation.preview(place)
}

function go(place: Place) {
  navigation.start(place)
  stage.goHome()
}

/** Where one is going, or thinking of going. */
const place = computed(() => destination.value ?? previewed.value)

/** What there is to say as long as there is no road to show. */
const notice = computed(() => {
  if (status.value === 'arrived') return 'Vous êtes arrivé'
  if (status.value === 'failed') return 'Pas d’itinéraire'
  return (destination.value ? progress.value : route.value) ? null : 'Calcul de l’itinéraire'
})
const time = computed(() => travelTime((progress.value ?? route.value)?.duration ?? 0))
const distance = computed(() => formatDistance((progress.value ?? route.value)?.distance ?? 0))
const arrival = computed(() => {
  if (progress.value) return formatClock(progress.value.arrival)
  return formatClock(new Date((now.value?.getTime() ?? Date.now()) + (route.value?.duration ?? 0) * 1000))
})

/** Kept apart from the progress, which changes at each position: the list must not. */
const next = computed(() => progress.value?.next)
const before = computed(() => progress.value && formatDistance(progress.value.nextDistance))
const steps = computed(() => {
  const all = route.value?.steps ?? []
  const from = next.value ? all.indexOf(next.value) : all.length
  return all.slice(from).map((step, i) => ({ step, distance: i ? formatDistance(all[from + i - 1]!.distance) : before.value }))
})

watch(searching, purpose => map.cover(purpose !== null))
watch(place, now => (now ? map.overview() : map.follow()), { immediate: true })

let naming: AbortController | undefined
watch(map.picked, async point => {
  naming?.abort()
  if (!point) return
  const { signal } = (naming = new AbortController())
  const [longitude, latitude] = point
  const found = await navigation.describe(point, signal).catch(() => ({ name: 'Point sur la carte', detail: null, longitude, latitude }))
  if (signal.aborted) return
  searching.value = null
  navigation.preview(found)
  map.pick(null)
})

onBeforeUnmount(() => {
  naming?.abort()
  map.pick(null)
  map.cover(false)
  if (previewed.value) navigation.stop()
})
</script>

<template>
  <section>
    <div class="panel">
      <PanelHead @back="stage.goHome">
        <h1 v-if="destination">Itinéraire en cours</h1>
        <button v-else type="button" class="field" @click="searching = 'trip'">
          {{ placeholders.trip }}<Search :size="32" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </PanelHead>

      <Transition name="content">
        <div v-if="place" :key="`${place.longitude} ${place.latitude}`" class="content">
          <h2>{{ place.name }}</h2>
          <p v-if="place.detail" class="detail">{{ place.detail }}</p>
          <p v-if="notice" class="notice">{{ notice }}</p>
          <div v-else class="facts">
            <p class="time">{{ time.value }}<span class="unit">{{ time.unit }}</span></p>
            <p class="more"><span>{{ distance }}</span><span>arrivée {{ arrival }}</span></p>
          </div>

          <template v-if="destination">
            <ol v-if="!notice" class="steps">
              <li v-for="{ step, distance: metres } in steps" :key="step.at">
                <ManeuverIcon class="arrow" :step="step" small />
                <span class="road">{{ step.maneuver === 'arrive' ? destination.name : (step.road ?? step.instruction) }}</span>
                <span class="metres">{{ metres }}</span>
              </li>
            </ol>
            <div v-if="status !== 'arrived'" class="actions">
              <BaseButton v-if="status === 'failed'" label="Réessayer" @click="navigation.retry" />
              <BaseButton label="Arrêter le guidage" @click="navigation.stop" />
            </div>
          </template>
          <div v-else class="actions">
            <BaseButton v-if="status === 'failed'" label="Réessayer" @click="navigation.retry" />
            <button v-else type="button" class="go" @click="go(place)">Y aller</button>
          </div>
        </div>
        <PlaceList v-else class="content places" @pick="pick" @define="name => (searching = name)" />
      </Transition>
    </div>

    <Transition name="typing">
      <PlaceSearch v-if="searching" :key="searching" :placeholder="placeholders[searching]" @pick="pick" @cancel="searching = null">
        <PlaceList v-if="searching === 'trip'" @pick="pick" @define="name => (searching = name)" />
      </PlaceSearch>
    </Transition>
  </section>
</template>

<style scoped>
.panel {
  position: absolute;
  inset: 0 auto 0 0;
  width: 608px;
  padding: var(--space-3);
  border-right: 1px solid var(--line);
  background: var(--background);
  pointer-events: auto;
}
h1 {
  color: var(--text-dim);
  font-size: var(--type-value);
  font-weight: 400;
}
.field {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  height: 72px;
  padding: 0 var(--space-1);
  border-bottom: 2px solid var(--text-dim);
  color: var(--text-dim);
  font-size: var(--type-value);
}
.content {
  position: absolute;
  inset: 112px var(--space-3) var(--space-3);
  display: flex;
  flex-direction: column;
}
.places {
  display: block;
  bottom: 0;
  overflow-y: auto;
  scrollbar-width: none;
}
.content-enter-active {
  transition: opacity 0.25s ease-out;
}
.content-leave-active {
  display: none;
}
.content-enter-from {
  opacity: 0;
}

h2 {
  margin-top: var(--space-2);
  display: -webkit-box;
  flex: none;
  overflow: hidden;
  font-size: var(--type-title);
  font-weight: 600;
  line-height: 1.15;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.detail {
  overflow: hidden;
  flex: none;
  margin-top: var(--space-1);
  color: var(--text-dim);
  font-size: 28px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.facts,
.notice {
  flex: none;
  margin-top: var(--space-3);
}
.notice {
  color: var(--text-dim);
  font-size: var(--type-value);
}
.time {
  font-size: var(--type-figure);
  font-weight: 600;
  line-height: 1;
}
.unit {
  margin-left: 12px;
  font-size: 40px;
  font-weight: 500;
}
.more {
  display: flex;
  gap: var(--space-4);
  margin-top: var(--space-2);
  font-size: var(--type-value);
}
.actions {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: var(--space-1);
  margin-top: auto;
}
.go {
  height: 104px;
  border-radius: var(--radius);
  background: var(--amber);
  color: var(--background);
  font-size: 40px;
  font-weight: 600;
}
.go:active {
  opacity: 0.7;
}

.steps {
  flex: 1;
  min-height: 0;
  margin: var(--space-3) 0;
  padding: 0;
  overflow-y: auto;
  border-top: 1px solid var(--line);
  list-style: none;
  scrollbar-width: none;
}
li {
  display: flex;
  align-items: center;
  gap: 20px;
  height: 76px;
  border-bottom: 1px solid var(--line);
}
.arrow {
  width: 48px;
  height: 48px;
}
.road {
  flex: 1;
  overflow: hidden;
  font-size: 26px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.metres {
  color: var(--text-dim);
  font-size: 24px;
}
</style>
