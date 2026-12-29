<script setup lang="ts">
import { ArrowLeft, KeyRound, ListMusic } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import ActionRow from '../apps/settings/controls/ActionRow.vue'
import SettingGroup from '../apps/settings/controls/SettingGroup.vue'
import BaseButton from '../ui/BaseButton.vue'
import ScreenKeyboard from '../ui/ScreenKeyboard.vue'
import { useSpotifySession, type SpotifyProblem } from './session'

/** How Spotify writes them. */
const CLIENT_ID = /^[0-9a-f]{32}$/i

const problems: Record<SpotifyProblem, string> = {
  signIn: 'La connexion n’a pas abouti',
  expired: 'Connexion expirée ou retirée',
  client: 'Identifiant inconnu de Spotify',
  refused: 'Compte refusé : Premium et accès à l’app requis',
}

const { clientId, connected, problem, returnAddress, reachable, setClientId, connect, disconnect } = useSpotifySession()

const status = computed(() => (problem.value ? problems[problem.value] : connected.value ? 'Connecté' : 'Pas connecté'))

const typing = ref(false)
const typed = ref('')
const wrong = ref(false)
watch(typed, () => (wrong.value = false))

function edit() {
  typed.value = clientId.value ?? ''
  wrong.value = false
  typing.value = true
}

function submit() {
  const id = typed.value.trim()
  wrong.value = !CLIENT_ID.test(id)
  if (wrong.value) return
  if (id !== clientId.value) setClientId(id)
  typing.value = false
}
</script>

<template>
  <SettingGroup title="Spotify">
    <ActionRow
      label="Identifiant client"
      :detail="clientId ?? 'De votre app, sur developer.spotify.com'"
      :icon="KeyRound"
      :action="{ label: clientId ? 'Modifier' : 'Saisir', run: edit }"
      :remove="clientId ? { label: 'Effacer', run: () => setClientId(null) } : undefined"
    />
    <ActionRow
      v-if="clientId && (reachable || connected)"
      label="Compte"
      :detail="status"
      :icon="ListMusic"
      :active="connected && !problem"
      :action="connected && !problem ? { label: 'Déconnecter', run: disconnect } : { label: 'Se connecter', run: () => void connect() }"
    />
    <p v-if="!reachable" class="note">Spotify n’accepte la connexion que si cet écran est ouvert en https ou sur http://127.0.0.1.</p>
    <p v-else-if="!connected" class="note">Facultatif : la suite et les playlists. Adresse de retour à déclarer : {{ returnAddress }}</p>
    <p v-else class="note">La suite et les playlists sont dans Musique quand Spotify joue.</p>
  </SettingGroup>
  <Teleport v-if="typing" to=".settings">
    <div class="typing">
      <header>
        <BaseButton :icon="ArrowLeft" label="Retour" icon-only quiet @click="typing = false" />
        <h2>Identifiant client Spotify</h2>
        <p class="answer" :class="{ wrong }">{{ wrong ? '32 signes attendus, chiffres et lettres de a à f' : `${typed.trim().length} sur 32` }}</p>
      </header>
      <input v-model="typed" type="text" inputmode="none" autocomplete="off" spellcheck="false" aria-label="Identifiant client" />
      <ScreenKeyboard v-model="typed" class="keyboard" submit-label="Enregistrer" @submit="submit" />
    </div>
  </Teleport>
</template>

<style scoped>
.typing {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--space-3) 0;
  background: var(--background);
}
.typing > * {
  width: 1120px;
}
header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
h2 {
  font-size: var(--type-value);
  font-weight: 500;
}
.answer {
  flex: 1;
  color: var(--text-dim);
  text-align: right;
}
.wrong {
  color: var(--red);
}
input {
  height: 80px;
  margin-top: var(--space-2);
  padding: 0 var(--space-3);
  border: 0;
  outline: none;
  border-radius: var(--radius);
  background: var(--button);
  color: inherit;
  font: 500 var(--type-value) / 1.2 Barlow, sans-serif;
}
.keyboard {
  margin-top: auto;
}
</style>
