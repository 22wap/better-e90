<script setup lang="ts">
import { computed } from 'vue'
import { useNavigation } from '.'
import { useClock } from '../car'
import { useStage } from '../stage/stage'
import BaseButton from '../ui/BaseButton.vue'
import { formatClock, formatDistance, formatTravelTime } from './format'
import { ANSWER_MS } from './trip-proposal'
import { usePlaceQuestion } from './use-place-question'
import { useTripProposal } from './use-trip-proposal'

const { destination, progress } = useNavigation()
const { question, other, place, kept, accept: keep, keepAs, refuse: refusePlace } = usePlaceQuestion()
/** What was just kept is said first. */
const ready = computed(() => !kept.value)
const { proposal, confirmed, road, startsAlone, accept, refuse } = useTripProposal(ready)
const { mode } = useStage()
const { now } = useClock()

const questions = { home: 'Rentrer à la maison ?', work: 'Aller au travail ?' }
const confirmations = { home: 'En route pour la maison', work: 'En route pour le travail' }
const labels = { home: 'Domicile', work: 'Travail' }
const arrival = computed(() => road.value && formatClock(new Date(now().getTime() + road.value.duration * 1000)))
</script>

<!-- The size, the place and the surface of the guidance panel: accepted while rolling, it melts into it. At a standstill it confirms, then goes. -->
<template>
  <Transition :name="destination && mode === 'drive' ? 'accepted' : 'proposal'">
    <section v-if="proposal || confirmed || question || kept" class="proposal" :class="{ over: destination }">
      <Transition name="page">
        <div v-if="proposal" class="page">
          <div class="words" :class="{ told: road || startsAlone }">
            <p class="question">{{ questions[proposal.to] }}</p>
            <p class="facts">
              <template v-if="road">
                <span class="time">{{ formatTravelTime(road.duration) }}</span>
                <span>arrivée {{ arrival }}</span>
              </template>
              <span v-if="startsAlone" class="alone">départ automatique</span>
            </p>
          </div>
          <div class="answers">
            <button type="button" class="go" @click="accept">Y aller</button>
            <BaseButton class="no" label="Non" @click="refuse" />
          </div>
          <div class="track"><div class="left" :style="{ animationDuration: `${ANSWER_MS}ms` }" /></div>
        </div>
        <div v-else-if="question" class="page">
          <div class="words" :class="{ told: place }">
            <p class="question long">Enregistrer ici comme {{ labels[question.to].toLowerCase() }} ?</p>
            <p class="facts"><span class="address">{{ place?.name }}</span></p>
          </div>
          <div class="answers">
            <button type="button" class="go" @click="keep">{{ labels[question.to] }}</button>
            <BaseButton v-if="other" class="other" :label="labels[other]" @click="keepAs(other)" />
            <BaseButton class="no" label="Non" @click="refusePlace" />
          </div>
          <div class="track"><div class="left" :style="{ animationDuration: `${ANSWER_MS}ms` }" /></div>
        </div>
        <div v-else-if="kept" class="page">
          <div class="confirmation">
            <p class="title">{{ labels[kept] }} enregistré</p>
            <p class="place">{{ place?.name }}</p>
          </div>
        </div>
        <div v-else-if="confirmed" class="page">
          <div class="confirmation">
            <p class="title">{{ confirmations[confirmed] }}</p>
            <p class="place">{{ destination?.name }}</p>
          </div>
          <p v-if="progress" class="summary">
            <span class="time">{{ formatClock(progress.arrival) }}</span>
            <span>{{ formatTravelTime(progress.duration) }}</span>
            <span>{{ formatDistance(progress.distance) }}</span>
          </p>
        </div>
      </Transition>
    </section>
  </Transition>
</template>

<style scoped>
.proposal {
  position: relative;
  flex: none;
  width: 560px;
  height: 232px;
  border-radius: var(--radius);
  background: rgb(12 13 14 / 0.94);
  pointer-events: auto;
}
.page {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
}
.words {
  flex: 1;
  padding: 14px var(--space-3) 0;
}
/* Alone, the question stands in the middle; it makes room when there is more to tell. */
.question {
  font-size: var(--type-title);
  font-weight: 600;
  line-height: 1.15;
  transform: translateY(18px);
  transition: transform var(--calm) var(--ease-out);
}
.long {
  font-size: var(--type-value);
  line-height: 50px;
}
.address {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.facts {
  display: flex;
  gap: var(--space-3);
  margin-top: 4px;
  color: var(--text-dim);
  font-size: 28px;
  opacity: 0;
  transition: opacity var(--calm);
}
.told .question {
  transform: none;
}
.told .facts {
  opacity: 1;
}
.time {
  color: var(--text);
  font-weight: 500;
}
.alone {
  margin-left: auto;
}
.answers {
  display: flex;
  gap: var(--space-2);
  padding: 0 var(--space-3);
}
.go {
  flex: 1;
  height: 80px;
  border-radius: var(--radius);
  background: var(--amber);
  color: var(--background);
  font-size: var(--type-value);
  font-weight: 600;
}
.go:active {
  opacity: 0.7;
}
.other {
  flex: 1;
  height: 80px;
  padding: 0;
  font-size: 28px;
}
.no {
  width: 152px;
  height: 80px;
  font-size: 28px;
}
.track {
  height: 4px;
  margin: 14px var(--space-3);
  background: var(--line);
}
.left {
  height: 100%;
  background: var(--text-dim);
  transform-origin: left;
  animation: run-out linear forwards;
}
.confirmation {
  margin: auto var(--space-3);
}
.title {
  font-size: var(--type-title);
  font-weight: 600;
  line-height: 1.15;
}
.place {
  overflow: hidden;
  color: var(--text-dim);
  font-size: 30px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.summary {
  display: flex;
  gap: var(--space-4);
  margin: 0 var(--space-3);
  border-top: 1px solid var(--line);
  color: var(--text-dim);
  font-size: 28px;
  line-height: 63px;
}

@keyframes run-out {
  to {
    transform: scaleX(0);
  }
}

.proposal-enter-active,
.proposal-leave-active,
.accepted-leave-active,
.page-enter-active,
.page-leave-active {
  transition: opacity var(--calm);
}
.proposal-enter-from,
.proposal-leave-to,
.accepted-leave-to,
.page-enter-from,
.page-leave-to {
  opacity: 0;
}
/* On top of the guidance panel, which already holds the place below, seen or not. */
.over,
.accepted-leave-active {
  position: absolute;
  z-index: 1;
}
</style>
