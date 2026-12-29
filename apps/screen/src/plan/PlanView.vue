<script setup lang="ts">
import { Search } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useClock } from '../car'
import { useMapControl } from '../map/map-control'
import { useNavigation, type Place } from '../navigation'
import { samePlace } from '../navigation/guidance'
import { formatClock, formatDistance, travelTime } from '../navigation/format'
import ManeuverIcon from '../navigation/ManeuverIcon.vue'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import BaseButton from '../ui/BaseButton.vue'
import PanelHead from './PanelHead.vue'
import PlaceList from './PlaceList.vue'
import PlaceSearch from './PlaceSearch.vue'
import { usualPlaces } from './usual-places'

const navigation = useNavigation()
const { status, doubt, destination, previewed, route, progress } = navigation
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

const isKept = (name: 'home' | 'work', place: Place) => preferences[name] !== null && samePlace(preferences[name], place)

/** What the last touches replaced: a second one gives it back. */
let replaced: { home?: Place | null; work?: Place | null } = {}
watch(previewed, () => (replaced = {}))

function toggleKept(name: 'home' | 'work', place: Place) {
  if (isKept(name, place)) preferences[name] = replaced[name] ?? null
  else {
    replaced[name] = preferences[name]
    preferences[name] = place
  }
}

/** What there is to say as long as there is no road to show. */
const notice = computed(() => {
  if (status.value === 'arrived') return 'Vous êtes arrivé'
  if (status.value === 'failed') return 'Pas d’itinéraire'
  if (destination.value ? progress.value : route.value) return null
  return doubt.value === 'noPosition' ? 'En attente de la position' : 'Calcul de l’itinéraire'
})
const time = computed(() => travelTime((progress.value ?? route.value)?.duration ?? 0))
const distance = computed(() => formatDistance((progress.value ?? route.value)?.distance ?? 0))
const arrival = computed(() => {
  if (progress.value) return formatClock(progress.value.arrival)
  return formatClock(new Date(now().getTime() + (route.value?.duration ?? 0) * 1000))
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
        <div v-if="destination" class="goal">
          <h1>{{ destination.name }}</h1>
          <p v-if="destination.detail" class="detail">{{ destination.detail }}</p>
        </div>
        <button v-else type="button" class="field" @click="searching = 'trip'">
          {{ placeholders.trip }}<Search :size="32" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </PanelHead>

      <Transition name="content">
        <div v-if="destination" class="content">
          <p v-if="notice" class="notice">{{ notice }}</p>
          <template v-else>
            <p class="left"><b>{{ time.value }} {{ time.unit }}</b><span>{{ distance }}</span><span>arrivée {{ arrival }}</span></p>
            <ol class="steps">
              <li v-for="{ step, distance: metres } in steps" :key="step.at">
                <ManeuverIcon class="arrow" :step="step" small />
                <span class="road">{{ step.maneuver === 'arrive' ? destination.name : (step.road ?? step.instruction) }}</span>
                <span class="metres">{{ metres }}</span>
              </li>
            </ol>
          </template>
          <div v-if="status !== 'arrived'" class="actions">
            <BaseButton v-if="status === 'failed'" label="Réessayer" @click="navigation.retry" />
            <BaseButton label="Arrêter le guidage" @click="navigation.stop" />
          </div>
        </div>

        <div v-else-if="previewed" :key="`${previewed.longitude} ${previewed.latitude}`" class="content preview">
          <h1>{{ previewed.name }}</h1>
          <p v-if="previewed.detail" class="detail">{{ previewed.detail }}</p>
          <p v-if="notice" class="notice">{{ notice }}</p>
          <template v-else>
            <p class="time">{{ time.value }}<span class="unit">{{ time.unit }}</span></p>
            <p class="more"><span>{{ distance }}</span><span>arrivée {{ arrival }}</span></p>
          </template>
          <div class="actions">
            <div class="keep" role="group" aria-label="Enregistrer comme">
              <BaseButton
                v-for="{ name, label, icon } in usualPlaces"
                :key="name"
                quiet
                :label="label"
                :icon="icon"
                :active="isKept(name, previewed)"
                @click="toggleKept(name, previewed)"
              />
            </div>
            <BaseButton v-if="status === 'failed'" label="Réessayer" @click="navigation.retry" />
            <button v-else type="button" class="go" @click="go(previewed)">Y aller</button>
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

h1,
.detail {
  flex: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
h1 {
  font-size: var(--type-value);
  font-weight: 600;
  line-height: 40px;
}
.detail {
  color: var(--text-dim);
  font-size: 24px;
}
.goal {
  flex: 1;
  min-width: 0;
}
.preview {
  padding-top: var(--space-2);
}
/* Alone on its panel, a name has room for a second line. */
.preview h1 {
  display: -webkit-box;
  font-size: var(--type-title);
  line-height: 1.15;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.preview .detail {
  margin-top: var(--space-1);
  font-size: 28px;
}
.notice {
  margin-top: var(--space-3);
  color: var(--text-dim);
  font-size: var(--type-value);
}
.time {
  margin-top: var(--space-3);
  font-size: var(--type-figure);
  font-weight: 600;
  line-height: 1;
}
.unit {
  margin-left: 12px;
  font-size: 40px;
  font-weight: 500;
}
.more,
.left {
  display: flex;
  gap: var(--space-4);
  font-size: var(--type-value);
}
.more {
  margin-top: var(--space-2);
}
.left {
  flex: none;
  margin-top: var(--space-2);
  color: var(--text-dim);
}
.left b {
  color: var(--text);
  font-weight: 600;
}
.actions {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: var(--space-1);
  margin-top: auto;
}
.keep {
  display: flex;
  justify-content: space-between;
}
.keep > * {
  color: var(--text-dim);
}
.keep > .active {
  color: var(--amber);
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
  margin: var(--space-2) 0 var(--space-3);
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
