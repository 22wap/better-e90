<script setup lang="ts">
import { Bluetooth, Play, Plus, Settings, Smartphone } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useBluetooth, useDevice, useMedia } from '../../device'
import { useStage } from '../../stage/stage'
import { useAction } from '../../ui/use-action'
import CoverArt from './CoverArt.vue'

/** Longer than a phone takes to answer. */
const CONNECTION_MS = 12_000

const { status } = useDevice()
const { bluetooth, phone, connect, setEnabled } = useBluetooth()
const { toggle } = useMedia()
const { open } = useStage()
const { refusal, run } = useAction()

const phones = computed(() => bluetooth.value?.devices.filter(({ kind }) => kind === 'phone') ?? [])
const connecting = ref<string | null>(null)
let patience: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(patience))

const advice = computed(() => {
  if (status.value !== 'online') return 'Pas de liaison avec le poste.'
  if (!bluetooth.value) return 'Le Bluetooth ne répond pas.'
  if (!bluetooth.value.enabled) return 'Le Bluetooth est coupé.'
  if (phone.value) return `${phone.value.name} est connecté.`
  return phones.value.length ? 'Aucun téléphone connecté.' : 'Aucun téléphone associé.'
})

async function join(id: string) {
  connecting.value = id
  clearTimeout(patience)
  patience = setTimeout(() => (connecting.value = null), CONNECTION_MS)
  const { ok } = await run(connect(id))
  if (!ok) connecting.value = null
}
</script>

<template>
  <div class="nothing">
    <CoverArt :src="null" class="cover" />
    <div class="side">
      <h1>Rien en lecture</h1>
      <p :class="{ refusal }" role="status">{{ refusal ?? advice }}</p>
      <template v-if="bluetooth">
        <button v-if="!bluetooth.enabled" type="button" class="row" @click="run(setEnabled(true))"><Bluetooth />Activer le Bluetooth</button>
        <button v-else-if="phone" type="button" class="row" @click="run(toggle())"><Play />Lancer la lecture</button>
        <div v-else-if="phones.length" class="phones">
          <button v-for="{ id, name } in phones" :key="id" type="button" class="row" :disabled="connecting === id" @click="join(id)">
            <Smartphone /><span class="name">{{ name }}</span><span class="state">{{ connecting === id ? 'Connexion…' : 'Connecter' }}</span>
          </button>
        </div>
      </template>
      <button v-if="status === 'online' && !phone" type="button" class="row" @click="open('settings', 'phone')">
        <template v-if="bluetooth?.enabled"><Plus />Associer un téléphone</template>
        <template v-else><Settings />Ouvrir les réglages</template>
      </button>
    </div>
  </div>
</template>

<style scoped>
.nothing {
  display: flex;
  align-items: center;
  gap: 72px;
  height: 100%;
}
.cover {
  flex: none;
  width: 600px;
  height: 600px;
  border-radius: 8px;
}
.side {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  max-height: 100%;
}
h1 {
  font-size: 60px;
  font-weight: 600;
}
p {
  margin: 12px 0 36px;
  font-size: 30px;
  color: var(--text-dim);
}
.refusal {
  color: var(--red);
}
.phones {
  min-height: 0;
  overflow-y: auto;
}
.row {
  display: flex;
  flex: none;
  align-items: center;
  gap: 24px;
  width: 100%;
  height: 100px;
  padding: 0 12px 0 0;
  border-top: 1px solid var(--line);
  font-size: 32px;
  text-align: left;
}
.row:last-child {
  border-bottom: 1px solid var(--line);
}
.phones .row:last-child {
  border-bottom: 0;
}
.row:active {
  background: rgb(255 255 255 / 8%);
}
.row svg {
  flex: none;
  width: 40px;
  height: 40px;
  stroke-width: 1.75;
  color: var(--text-dim);
}
.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.state {
  font-size: 26px;
  color: var(--text-dim);
}
</style>
