<script setup lang="ts">
import { KeyRound, ListMusic } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useSpotifySession, type SpotifyProblem } from '../../../spotify/session'
import ActionRow from '../controls/ActionRow.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import TypingPage from '../controls/TypingPage.vue'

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
  <TypingPage
    v-if="typing"
    v-model="typed"
    title="Identifiant client Spotify"
    :hint="wrong ? '32 signes attendus, chiffres et lettres de a à f' : `${typed.trim().length} sur 32`"
    :wrong="wrong"
    @submit="submit"
    @cancel="typing = false"
  />
</template>
