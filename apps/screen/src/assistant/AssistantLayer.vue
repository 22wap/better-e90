<script setup lang="ts">
import { Check, Keyboard } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import { useAssistant } from '.'
import { usePosition } from '../device'
import type { Place } from '../navigation'
import { formatDistance } from '../navigation/format'
import { metresBetween } from '../navigation/geometry'
import BaseButton from '../ui/BaseButton.vue'
import ScreenKeyboard from '../ui/ScreenKeyboard.vue'
import RisingWords from './RisingWords.vue'
import { useExchange } from './use-exchange'
import VoiceLine from './VoiceLine.vue'

const examples = ['Emmène-moi à la gare de Melun', 'Quelle est la température d’huile ?', 'Combien de kilomètres avec ce plein ?', 'Morceau suivant']

const { open, toggle } = useAssistant()
const { phase, heard, said, detail, choices, written, canWrite, onBoard, level, start, stop, write, submit, choose } = useExchange(() => open.value && toggle())
const { position } = usePosition()

watch(open, on => (on ? start() : stop()))

/** Of several places called the same, the town is what tells them apart. */
const namesakes = computed(() => choices.value.every(({ name }) => name === choices.value[0]!.name))
const away = ({ longitude, latitude }: Place) =>
  position.value && formatDistance(metresBetween([position.value.longitude, position.value.latitude], [longitude, latitude]))
</script>

<!-- A panel rises from the bottom and leaves the road in sight. A touch anywhere but on a button closes it. -->
<template>
  <div class="assistant" role="dialog" aria-label="Assistant" :aria-hidden="!open">
    <div v-if="open" class="outside" @click="toggle" />
    <Transition name="panel">
      <section v-if="open" class="panel" :class="[phase, { writing: phase === 'writing' }]" @click="toggle">
        <VoiceLine :phase="phase" :level="level" />

        <Transition name="fade">
          <div v-if="phase === 'writing'" class="desk" @click.stop>
            <p class="field"><span class="typed">{{ written }}</span><span class="caret" /><span v-if="!written" class="hint">Que voulez-vous ?</span></p>
            <ScreenKeyboard v-model="written" submit-label="Envoyer" @submit="submit()" />
            <div class="examples">
              <button v-for="example in examples" :key="example" type="button" @click="submit(example)">{{ example }}</button>
            </div>
          </div>

          <div v-else class="talk" aria-live="polite">
            <RisingWords class="heard" :class="{ small: said, medium: choices.length && !said }" :text="heard" />
            <Transition name="fade"><p v-if="phase === 'listening' && !heard && !said" class="invite">Je vous écoute</p></Transition>

            <div class="answer" :class="{ alone: !heard, brief: choices.length }">
              <Transition name="mark"><Check v-if="phase === 'done'" class="mark" :size="64" :stroke-width="1.75" /></Transition>
              <div class="lines" :class="{ shifted: phase === 'done' }">
                <RisingWords class="said" :text="said" />
                <p v-if="detail" class="detail">{{ detail }}</p>
              </div>
            </div>

            <ol v-if="choices.length" class="choices">
              <li v-for="(place, index) in choices" :key="`${place.longitude} ${place.latitude}`" :style="{ animationDelay: `${index * 60}ms` }">
                <button type="button" @click.stop="choose(place)">
                  <span class="number">{{ index + 1 }}</span>
                  <span class="words">
                    <span class="name">{{ namesakes ? place.detail : place.name }}</span>
                    <span class="where"><span class="town">{{ namesakes ? place.name : place.detail }}</span><span class="away">{{ away(place) }}</span></span>
                  </span>
                </button>
              </li>
            </ol>
          </div>
        </Transition>

        <Transition name="fade"><p v-if="onBoard && phase !== 'writing'" class="on-board">Hors ligne</p></Transition>
        <Transition name="fade">
          <BaseButton v-if="canWrite" class="write" label="Écrire" :icon="Keyboard" @click.stop="write" />
        </Transition>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.assistant {
  overflow: hidden;
}
.outside {
  position: absolute;
  inset: 0;
  pointer-events: auto;
}
/* As tall as the screen, and lowered: it only ever slides. */
.panel {
  position: absolute;
  inset: 0 0 0 var(--bar-width);
  background: var(--background);
  pointer-events: auto;
  transform: translateY(380px);
  transition: transform 0.45s var(--ease-out);
}
.panel.writing {
  transform: translateY(84px);
}
.panel-enter-from,
.panel-leave-to {
  transform: translateY(740px);
}
.panel-leave-active {
  transition: transform 0.3s ease-in;
}

.talk,
.desk {
  position: absolute;
  inset: 0;
}
.heard,
.invite,
.answer {
  position: absolute;
  left: 88px;
  width: 1500px;
}
.heard,
.invite {
  top: 56px;
  font-size: 64px;
  font-weight: 500;
  line-height: 1.18;
}
.heard {
  transform-origin: 0 0;
  transition:
    transform 0.5s var(--ease-out),
    opacity 0.5s var(--ease-out);
}
.heard.small {
  display: -webkit-box;
  overflow: hidden;
  opacity: 0.62;
  transform: translateY(-20px) scale(0.42);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.heard.medium {
  transform: translateY(-4px) scale(0.69);
}
.invite {
  color: var(--text-dim);
}
.answer {
  top: 112px;
}
.answer.alone {
  top: 80px;
}
.said {
  font-size: 56px;
  font-weight: 500;
  line-height: 1.18;
}
.lines {
  transition: transform var(--calm) var(--ease-out);
}
.shifted {
  transform: translateX(92px);
}
.brief .said {
  font-size: var(--type-title);
}
.detail {
  margin-top: var(--space-1);
  color: var(--text-dim);
  font-size: var(--type-value);
}
.mark {
  position: absolute;
  top: 1px;
  left: 0;
  color: var(--amber);
}

.choices {
  position: absolute;
  top: 184px;
  left: 88px;
  right: 88px;
  display: flex;
  gap: var(--space-3);
  padding: 0;
  list-style: none;
}
li {
  flex: 1 1 0;
  min-width: 0;
  max-width: 540px;
  animation: come 0.42s var(--ease-out) backwards;
}
@keyframes come {
  from {
    opacity: 0;
    transform: translateY(24px);
  }
}
li button {
  display: flex;
  align-items: center;
  gap: 20px;
  width: 100%;
  height: 128px;
  padding: 0 var(--space-3);
  border-radius: var(--radius);
  background: var(--button);
  text-align: left;
}
li button:active,
.examples button:active {
  opacity: 0.6;
}
.number {
  color: var(--amber);
  font-size: 56px;
  font-weight: 500;
}
.words {
  flex: 1;
  min-width: 0;
}
.name,
.town {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.name {
  display: block;
  font-size: 32px;
  font-weight: 500;
}
.where {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: 6px;
  color: var(--text-dim);
}
.away {
  flex: none;
}

.on-board {
  position: absolute;
  top: 116px;
  right: 40px;
  color: var(--text-dim);
}
.write {
  position: absolute;
  top: 32px;
  right: 32px;
}

.field {
  position: absolute;
  top: 40px;
  left: 88px;
  display: flex;
  align-items: center;
  width: 1640px;
  height: 72px;
  overflow: hidden;
  font-size: var(--type-title);
  white-space: pre;
}
.caret {
  flex: none;
  width: 3px;
  height: 48px;
  margin: 0 4px;
  background: var(--amber);
}
.hint {
  color: var(--text-dim);
}
.desk .keyboard {
  position: absolute;
  top: 144px;
  left: 88px;
}
.examples {
  position: absolute;
  top: 144px;
  left: 1256px;
  width: 472px;
}
.examples button {
  width: 100%;
  height: 88px;
  border-bottom: 1px solid var(--line);
  color: var(--text-dim);
  font-size: 27px;
  text-align: left;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--calm) ease-out;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.mark-enter-active {
  transition:
    opacity var(--calm) ease-out,
    transform var(--calm) var(--ease-out);
}
.mark-enter-from {
  opacity: 0;
  transform: scale(0.6);
}
</style>
