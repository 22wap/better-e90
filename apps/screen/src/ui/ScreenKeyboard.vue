<script setup lang="ts">
import { ArrowBigUp, ArrowBigUpDash, Delete } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

/** Our own French keyboard: 1120 x 432. It never takes the focus; give the field `inputmode="none"` to keep Android's away. */
const { submitLabel = 'Terminé' } = defineProps<{ submitLabel?: string }>()
const text = defineModel<string>({ required: true })
const emit = defineEmits<{ submit: [] }>()

const REPEAT_AFTER_MS = 450
const REPEAT_EVERY_MS = 70

const letters = ['1234567890', 'azertyuiop', 'qsdfghjklm', 'wxcvbn\'-']
/** With the two marks of the last row of letters, everything a password may hold. */
const symbols = ['éèêàâçùô€.', '@#&_,:;!?/', '()[]{}<>=+', '*%"$^~`|\\']

const page = ref<'letters' | 'symbols'>('letters')
const capitals = ref<'off' | 'once' | 'locked'>('off')
const rows = computed(() => {
  const keys = page.value === 'letters' ? letters : symbols
  return keys.map(row => [...(capitals.value === 'off' ? row : row.toUpperCase())])
})

/** The field takes what is typed at its next drawing only: a finger faster than that must not lose a letter. */
let typed = text.value
watch(text, now => (typed = now), { flush: 'sync' })
const write = (next: string) => (text.value = typed = next)

function type(key: string) {
  write(typed + key)
  if (capitals.value === 'once') capitals.value = 'off'
}

const shift = () => (capitals.value = ({ off: 'once', once: 'locked', locked: 'off' } as const)[capitals.value])

function turnPage() {
  page.value = page.value === 'letters' ? 'symbols' : 'letters'
  capitals.value = 'off'
}

let repeating: ReturnType<typeof setTimeout> | undefined
function erase(next = REPEAT_AFTER_MS) {
  write([...typed].slice(0, -1).join(''))
  repeating = setTimeout(erase, next, REPEAT_EVERY_MS)
}
const release = () => clearTimeout(repeating)
onBeforeUnmount(release)
</script>

<template>
  <div class="keyboard" @mousedown.prevent>
    <div v-for="(row, index) in rows" :key="index" class="row">
      <button
        v-if="index === 3 && page === 'letters'"
        type="button"
        class="special"
        :class="{ on: capitals !== 'off' }"
        aria-label="Majuscules"
        @pointerdown="shift"
      >
        <component :is="capitals === 'locked' ? ArrowBigUpDash : ArrowBigUp" :size="36" :stroke-width="1.75" />
      </button>
      <button v-for="key in row" :key="key" type="button" @pointerdown="type(key)">{{ key }}</button>
      <button
        v-if="index === 3"
        type="button"
        class="special"
        aria-label="Effacer"
        @pointerdown="erase()"
        @pointerup="release"
        @pointercancel="release"
        @pointerleave="release"
      >
        <Delete :size="36" :stroke-width="1.75" />
      </button>
    </div>
    <div class="row">
      <button type="button" class="special page" @pointerdown="turnPage">{{ page === 'letters' ? 'é @ #' : 'abc' }}</button>
      <button type="button" class="space" aria-label="Espace" @pointerdown="type(' ')" />
      <button type="button" class="special submit" @click="emit('submit')">{{ submitLabel }}</button>
    </div>
  </div>
</template>

<style scoped>
.keyboard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 1120px;
  height: 432px;
}
.row {
  display: flex;
  flex: 1;
  gap: 8px;
}
button {
  display: grid;
  flex: 1 1 0;
  place-items: center;
  min-width: 0;
  border-radius: var(--radius);
  background: var(--button);
  font-size: 34px;
}
button:active {
  background: #3a3d42;
}
.special {
  background: var(--panel);
  color: var(--text-dim);
  font-size: 26px;
}
.on {
  color: var(--amber);
}
.page {
  flex: 0 0 218px;
}
.space {
  flex: 1;
}
.submit {
  flex: 0 0 331px;
  color: var(--text);
  font-weight: 500;
}
</style>
