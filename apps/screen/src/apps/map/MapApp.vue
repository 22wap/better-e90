<script setup lang="ts">
import { ArrowLeft, Briefcase, Clock, House, LocateFixed, Minus, Pencil, Plus, Route as RouteIcon, Search } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useClock } from '../../car'
import { useMapControl } from '../../map/map-control'
import { useNavigation, type Place } from '../../navigation'
import { formatClock, formatDistance, travelTime } from '../../navigation/format'
import GuidancePanel from '../../navigation/GuidancePanel.vue'
import ManeuverIcon from '../../navigation/ManeuverIcon.vue'
import { usePreferences } from '../../preferences/preferences'
import { useStage } from '../../stage/stage'
import BaseButton from '../../ui/BaseButton.vue'
import PlaceRow from './PlaceRow.vue'
import PlaceSearch from './PlaceSearch.vue'

const navigation = useNavigation()
const { status, destination, previewed, route, progress } = navigation
const map = useMapControl()
const stage = useStage()
const preferences = usePreferences()

/** What the place being typed is for. */
const searching = ref<'trip' | 'home' | 'work' | null>(null)
const placeholders = { trip: 'Où allons-nous ?', home: 'Adresse du domicile', work: 'Adresse du travail' }
const usual = [
  { name: 'home', label: 'Domicile', icon: House },
  { name: 'work', label: 'Travail', icon: Briefcase },
] as const

function pick(place: Place) {
  const purpose = searching.value
  searching.value = null
  if (purpose === 'home' || purpose === 'work') preferences[purpose] = place
  else navigation.preview(place)
}

function go(place: Place) {
  navigation.start(place)
  stage.goHome()
}

const { now } = useClock()
const arrival = computed(() => route.value && formatClock(new Date((now.value?.getTime() ?? Date.now()) + route.value.duration * 1000)))

/** Kept apart from the progress, which changes at each position: the list must not. */
const next = computed(() => progress.value?.next)
const following = computed(() => {
  const steps = route.value?.steps ?? []
  const from = next.value ? steps.indexOf(next.value) + 1 : steps.length
  return steps.slice(from).map((step, i) => ({ step, distance: formatDistance(steps[from + i - 1]!.distance) }))
})

watch(previewed, place => {
  if (place) map.overview()
  else {
    map.pick(null)
    map.follow()
  }
})

let naming: AbortController | undefined
watch(map.picked, async point => {
  naming?.abort()
  if (!point) return
  if (destination.value) return map.pick(null)
  const { signal } = (naming = new AbortController())
  const [longitude, latitude] = point
  const place = await navigation.describe(point, signal).catch(() => ({ name: 'Point sur la carte', detail: null, longitude, latitude }))
  if (signal.aborted) return
  searching.value = null
  navigation.preview(place)
})

onBeforeUnmount(() => {
  naming?.abort()
  map.pick(null)
  map.follow()
  if (previewed.value) navigation.stop()
})
</script>

<template>
  <section class="map-app">
    <PlaceSearch v-if="searching" :key="searching" :placeholder="placeholders[searching]" @pick="pick" @cancel="searching = null">
      <template v-if="searching === 'trip'">
        <PlaceRow
          v-for="place in preferences.recentPlaces"
          :key="`${place.longitude} ${place.latitude}`"
          :icon="Clock"
          :name="place.name"
          :detail="place.detail"
          @click="pick(place)"
        />
      </template>
    </PlaceSearch>

    <template v-else>
      <div class="panel">
        <template v-if="destination">
          <GuidancePanel class="guidance" />
          <ol v-if="status !== 'failed'" class="scroll steps">
            <li v-for="{ step, distance } in following" :key="step.at">
              <ManeuverIcon class="arrow" :step="step" small />
              <span class="road">{{ step.maneuver === 'arrive' ? destination.name : (step.road ?? step.instruction) }}</span>
              <span class="distance">{{ distance }}</span>
            </li>
          </ol>
          <BaseButton class="wide" label="Arrêter le guidage" @click="navigation.stop" />
        </template>

        <template v-else-if="previewed">
          <BaseButton class="back" label="Retour" :icon="ArrowLeft" icon-only quiet @click="navigation.stop" />
          <h1>{{ previewed.name }}</h1>
          <p class="detail">{{ previewed.detail }}</p>
          <div v-if="status === 'ready' && route" class="facts">
            <p class="time">{{ travelTime(route.duration).value }}<span class="unit">{{ travelTime(route.duration).unit }}</span></p>
            <p class="more">
              <span>{{ formatDistance(route.distance) }}</span><span>arrivée {{ arrival }}</span>
            </p>
          </div>
          <p v-else class="facts state">{{ status === 'failed' ? 'Pas d’itinéraire' : 'Calcul de l’itinéraire' }}</p>
          <BaseButton v-if="status === 'failed'" class="wide" label="Réessayer" @click="navigation.retry" />
          <button v-else type="button" class="go" :disabled="status !== 'ready'" @click="go(previewed)">Y aller</button>
        </template>

        <template v-else>
          <button type="button" class="field" @click="searching = 'trip'"><Search :size="32" :stroke-width="1.75" />{{ placeholders.trip }}</button>
          <div class="scroll">
            <div v-for="{ name, label, icon } in usual" :key="name" class="usual">
              <PlaceRow
                :icon="icon"
                :name="label"
                :detail="preferences[name]?.name ?? 'À définir'"
                @click="preferences[name] ? navigation.preview(preferences[name]) : (searching = name)"
              />
              <BaseButton
                v-if="preferences[name]"
                class="change"
                :label="`Changer : ${label}`"
                :icon="Pencil"
                icon-only
                quiet
                @click="searching = name"
              />
            </div>
            <PlaceRow
              v-for="place in preferences.recentPlaces"
              :key="`${place.longitude} ${place.latitude}`"
              :icon="Clock"
              :name="place.name"
              :detail="place.detail"
              @click="navigation.preview(place)"
            />
          </div>
        </template>
      </div>

      <div class="controls">
        <BaseButton v-if="route" label="Vue d’ensemble" :icon="RouteIcon" icon-only :active="map.view.value === 'overview'" @click="map.overview" />
        <BaseButton label="Recentrer" :icon="LocateFixed" icon-only :active="map.view.value === 'follow'" @click="map.follow" />
        <BaseButton class="zoom" label="Zoomer" :icon="Plus" icon-only @click="map.zoomBy(1)" />
        <BaseButton label="Dézoomer" :icon="Minus" icon-only @click="map.zoomBy(-1)" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.map-app {
  pointer-events: none;
}
.panel {
  position: absolute;
  inset: 0 auto 0 0;
  display: flex;
  flex-direction: column;
  width: 608px;
  padding: var(--space-3);
  border-right: 1px solid var(--line);
  background: var(--background);
  pointer-events: auto;
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0;
  list-style: none;
  scrollbar-width: none;
}
.field {
  display: flex;
  flex: none;
  align-items: center;
  gap: 20px;
  height: 80px;
  padding: 0 var(--space-1);
  border-bottom: 2px solid var(--text-dim);
  color: var(--text-dim);
  font-size: var(--type-value);
}
.usual {
  position: relative;
}
.change {
  position: absolute;
  top: 8px;
  right: 0;
  color: var(--text-dim);
}

.back {
  margin-left: -20px;
}
h1 {
  display: -webkit-box;
  overflow: hidden;
  margin-top: var(--space-2);
  font-size: var(--type-title);
  font-weight: 600;
  line-height: 1.15;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.detail {
  margin-top: var(--space-1);
  color: var(--text-dim);
  font-size: 28px;
}
.facts {
  margin-top: var(--space-4);
  padding-top: var(--space-4);
  border-top: 1px solid var(--line);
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
.state {
  color: var(--text-dim);
  font-size: var(--type-value);
}
.go,
.wide {
  width: 100%;
  margin-top: auto;
}
.go {
  flex: none;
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
.go:disabled {
  background: var(--button);
  color: var(--text-dim);
}

.steps {
  margin: var(--space-2) var(--space-3);
  border-top: 1px solid var(--line);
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
.distance {
  color: var(--text-dim);
  font-size: 24px;
}

.controls {
  position: absolute;
  bottom: var(--space-3);
  left: 624px;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  pointer-events: auto;
}
.zoom {
  margin-top: var(--space-2);
}
</style>
