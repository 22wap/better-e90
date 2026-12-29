<script setup lang="ts">
import { computed } from 'vue'
import { useBluetooth } from '../../device'
import BaseButton from '../../ui/BaseButton.vue'
import { useAction } from '../../ui/use-action'

const { bluetooth, answerPairing } = useBluetooth()
const { running, refusal, run } = useAction()
const pairing = computed(() => bluetooth.value?.pairing ?? null)
/** Six figures are easier to compare three by three. */
const code = computed(() => pairing.value?.code.replace(/^(\d{3})(\d{3})$/, '$1\u00a0$2'))
</script>

<!-- Stands above everything: a phone may ask at any moment, whatever is on the screen. -->
<template>
  <div>
    <Transition name="request">
      <div v-if="pairing" class="scrim">
        <section role="alertdialog" aria-labelledby="pairing-title">
          <h2 id="pairing-title">Jumeler {{ pairing.name }} ?</h2>
          <p class="code">{{ code }}</p>
          <p class="hint" :class="{ refused: refusal }">{{ refusal ?? 'Le même code doit s’afficher sur l’appareil.' }}</p>
          <div class="answers">
            <BaseButton label="Refuser" :disabled="running > 0" @click="run(answerPairing(false))" />
            <BaseButton class="accept" label="Jumeler" :disabled="running > 0" @click="run(answerPairing(true))" />
          </div>
        </section>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.scrim {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 0.75);
  pointer-events: auto;
}
section {
  width: 760px;
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--panel);
  text-align: center;
}
h2 {
  overflow: hidden;
  font-size: var(--type-value);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.code {
  margin: var(--space-3) 0 var(--space-2);
  font-size: var(--type-figure);
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: 0.04em;
}
.hint {
  color: var(--text-dim);
}
.refused {
  color: var(--red);
}
.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
  margin-top: var(--space-4);
}
.answers button {
  height: 88px;
}
button.accept {
  background: var(--amber);
  color: var(--background);
}
.request-enter-active,
.request-leave-active {
  transition: opacity var(--calm) var(--ease-out);
}
.request-enter-from,
.request-leave-to {
  opacity: 0;
}
</style>
