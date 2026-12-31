<script setup lang="ts">
import { CarFront, MonitorSmartphone, Snowflake } from 'lucide-vue-next'
import { computed } from 'vue'
import { apps } from '../apps'
import { usePages } from '../apps/data/pages'
import { useClock, useOutsideTemperature, useSpeed } from '../car'
import { useProjection } from '../device'
import { useCountedAlerts } from '../notifications/alerts'
import { useStage } from '../stage/stage'
import { formatNumber } from '../ui/format'
import SeverityMark from '../ui/SeverityMark.vue'
import { useButtons } from '../actions/use-buttons'

const { app, parking, open, goHome } = useStage()
const { time } = useClock()
const { displayed: speed } = useSpeed()
const shownSpeed = computed(() => formatNumber(speed.value))
const { temperature, iceRisk } = useOutsideTemperature()
const alerts = useCountedAlerts()
const pages = usePages()
const projection = useProjection()
useButtons()

const places = [{ name: null, label: 'Accueil', icon: CarFront }, ...apps]
const current = computed(() => places.findIndex(({ name }) => name === app.value))

/** Where they are listed. The driver may have removed that page: then the data, as they were left. */
function openAlerts() {
  const page = pages.value.find(({ widgets }) => widgets.some(({ kind }) => kind === 'alerts'))
  open('data', page && String(page.id))
}
</script>

<template>
  <nav class="bar" aria-label="Applications">
    <p class="clock">{{ time }}</p>
    <Transition name="fade">
      <p v-if="app && parking !== 'full'" class="speed">{{ shownSpeed }}<span class="unit">km/h</span></p>
    </Transition>

    <div class="places">
      <div class="mark" :style="{ transform: `translateY(${current * 100}%)` }" />
      <button
        v-for="({ name, label, icon }, index) in places"
        :key="label"
        type="button"
        :class="{ current: index === current }"
        :aria-label="label"
        :aria-current="index === current ? 'page' : undefined"
        @click="name ? open(name) : goHome()"
      >
        <component :is="icon" :size="38" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </div>

    <Transition name="fade">
      <button v-if="projection.kind.value" type="button" class="projection" :aria-label="projection.name.value!" @click="projection.open">
        <MonitorSmartphone :size="38" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </Transition>

    <button v-if="alerts.length" type="button" class="alerts" :aria-label="`Alertes : ${alerts.length}. Voir les données`" @click="openAlerts">
      <SeverityMark :severity="alerts[0]!.severity" />{{ alerts.length }}
    </button>

    <p v-if="temperature !== null" class="outside">
      <Snowflake v-if="iceRisk" class="ice" :size="28" :stroke-width="1.75" role="img" aria-label="Risque de verglas" />
      {{ formatNumber(temperature, 1) }}°
    </p>
  </nav>
</template>

<style scoped>
.bar {
  border-right: 1px solid var(--line);
  background: var(--background);
  text-align: center;
}
.clock {
  position: absolute;
  inset: 22px 0 auto;
  font-size: var(--type-value);
  line-height: 36px;
  font-weight: 500;
}
.speed {
  position: absolute;
  inset: 70px 0 auto;
  font-size: 50px;
  line-height: 46px;
  font-weight: 500;
}
.unit {
  display: block;
  font-size: 20px;
  line-height: 20px;
  font-weight: 400;
  color: var(--text-dim);
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--calm);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.places {
  position: absolute;
  inset: 152px 0 auto;
}
.places button,
.projection {
  display: grid;
  width: 100%;
  height: 80px;
  place-items: center;
  color: var(--text-dim);
}
.places button {
  transition: color var(--quick);
}
.places button:active,
.projection:active {
  color: var(--text);
}
.places .current {
  color: var(--amber);
}
.mark {
  position: absolute;
  left: 0;
  width: 3px;
  height: 80px;
  transition: transform var(--calm) var(--ease-out);
}
.mark::before {
  content: '';
  position: absolute;
  inset: 20px 0;
  background: var(--amber);
}
/* Right under the apps, always at the same height: it comes and goes with the phone and nothing else moves. */
.projection {
  position: absolute;
  inset: 472px 0 auto;
}
.alerts {
  position: absolute;
  inset: 560px 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: var(--touch);
  font-weight: 500;
}
.outside {
  position: absolute;
  inset: auto 0 20px;
  color: var(--text-dim);
}
.ice {
  display: block;
  margin: 0 auto 2px;
  color: var(--text);
}
</style>
