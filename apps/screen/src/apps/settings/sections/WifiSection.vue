<script setup lang="ts">
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Wifi, WifiHigh, WifiLow } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useWifi } from '../../../device'
import BaseButton from '../../../ui/BaseButton.vue'
import { useAction } from '../../../ui/use-action'
import ScreenKeyboard from '../../../ui/ScreenKeyboard.vue'
import ActionRow from '../controls/ActionRow.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'

type Network = NonNullable<typeof wifi.value>['networks'][number]

const { wifi, setEnabled, search, connect, forget } = useWifi()
const { running, refusal, run } = useAction()

const byStrength = (a: Network, b: Network) => b.strength - a.strength
const known = computed(
  () =>
    wifi.value?.networks
      .filter(network => network.known || network.connected)
      .sort((a, b) => Number(b.connected) - Number(a.connected) || byStrength(a, b)) ?? [],
)
const others = computed(() => wifi.value?.networks.filter(network => !network.known && !network.connected).sort(byStrength) ?? [])

const icon = ({ strength }: Network) => (strength > 60 ? Wifi : strength > 30 ? WifiHigh : WifiLow)
const quality = ({ strength }: Network) => (strength > 60 ? 'Bon signal' : strength > 30 ? 'Signal moyen' : 'Signal faible')

/** The network whose password is being typed. */
const asked = ref<string | null>(null)
const password = ref('')
const visible = ref(false)

function ask(name: string) {
  asked.value = name
  password.value = ''
  visible.value = false
  refusal.value = null
}

async function submit() {
  if (!asked.value || !password.value || running.value) return
  const { ok } = await run(connect(asked.value, password.value))
  if (ok) asked.value = null
}

onMounted(() => void (wifi.value?.enabled && search()))
</script>

<template>
  <p v-if="!wifi" class="note">Le Wi-Fi du poste n’est pas disponible.</p>
  <div v-else-if="asked" class="password">
    <header>
      <BaseButton :icon="ArrowLeft" label="Retour aux réseaux" icon-only quiet @click="asked = null" />
      <h2>{{ asked }}</h2>
      <p class="answer" :class="{ refused: refusal }">{{ refusal ?? (running ? 'Connexion…' : '') }}</p>
    </header>
    <div class="field">
      <input
        v-model="password"
        :type="visible ? 'text' : 'password'"
        inputmode="none"
        autocomplete="off"
        aria-label="Mot de passe"
        placeholder="Mot de passe"
      />
      <BaseButton
        :icon="visible ? EyeOff : Eye"
        :label="visible ? 'Cacher le mot de passe' : 'Montrer le mot de passe'"
        icon-only
        quiet
        @click="visible = !visible"
      />
    </div>
    <ScreenKeyboard v-model="password" class="keyboard" submit-label="Se connecter" @submit="submit" />
  </div>
  <TwoColumns v-else>
    <template #left>
      <ToggleRow class="first" label="Wi-Fi" :on="wifi.enabled" :set="setEnabled" />
      <SettingGroup v-if="wifi.enabled" title="Réseaux enregistrés">
        <ActionRow
          v-for="network in known"
          :key="network.name"
          :label="network.name"
          :detail="network.connected ? 'Connecté' : quality(network)"
          :icon="icon(network)"
          :active="network.connected"
          :action="network.connected ? undefined : { label: 'Connecter', run: () => connect(network.name) }"
          ongoing="Connexion…"
          :remove="{ label: 'Oublier', run: () => forget(network.name) }"
        />
        <p v-if="!known.length" class="note">Aucun à portée.</p>
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup v-if="wifi.enabled" title="Autres réseaux">
        <template #aside>
          <BaseButton :label="wifi.searching ? 'Recherche…' : 'Actualiser'" :disabled="wifi.searching" @click="search" />
        </template>
        <ActionRow
          v-for="network in others"
          :key="network.name"
          :label="network.name"
          :detail="`${quality(network)}${network.secured ? '' : ', sans mot de passe'}`"
          :icon="network.secured ? LockKeyhole : icon(network)"
          :action="{ label: 'Connecter', run: () => (network.secured ? ask(network.name) : connect(network.name)) }"
          ongoing="Connexion…"
        />
        <p v-if="!others.length" class="note">{{ wifi.searching ? 'Recherche des réseaux…' : 'Aucun autre réseau à portée.' }}</p>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>

<style scoped>
.password {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  padding: var(--space-3) 0;
}
.password > * {
  width: 1120px;
}
header,
.field {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
h2 {
  overflow: hidden;
  font-size: var(--type-value);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.answer {
  flex: 1;
  color: var(--text-dim);
  text-align: right;
}
.answer.refused {
  color: var(--red);
}
.field {
  margin: var(--space-2) 0 var(--space-3);
  border-radius: var(--radius);
  background: var(--button);
}
input {
  flex: 1;
  height: 80px;
  padding: 0 var(--space-3);
  border: 0;
  outline: none;
  background: none;
  color: inherit;
  font:
    500 var(--type-value) Barlow,
    sans-serif;
}
input::placeholder {
  color: var(--text-dim);
  font-weight: 400;
}
.keyboard {
  margin-top: auto;
}
</style>
