<script setup lang="ts">
import { Bluetooth, Headphones, Search, Smartphone } from 'lucide-vue-next'
import { computed } from 'vue'
import { useBluetooth } from '../../../device'
import BaseButton from '../../../ui/BaseButton.vue'
import { useAction } from '../../../ui/use-action'
import ActionRow from '../controls/ActionRow.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const { bluetooth, setEnabled, setVisible, search, pair, connect, disconnect, forget } = useBluetooth()
const { refusal, run } = useAction()

const icons = { phone: Smartphone, audio: Headphones, other: Bluetooth }
const paired = computed(() =>
  (bluetooth.value?.devices ?? []).map(({ id, name, kind, connected, battery }) => ({
    id,
    name,
    icon: icons[kind],
    connected,
    detail: !connected ? 'Non connecté' : battery === null ? 'Connecté' : `Connecté, batterie ${Math.round(battery)} %`,
  })),
)
</script>

<template>
  <p v-if="!bluetooth" class="note">Le Bluetooth du poste n’est pas disponible.</p>
  <TwoColumns v-else>
    <template #left>
      <div>
        <ToggleRow class="first" label="Bluetooth" :on="bluetooth.enabled" :set="setEnabled" />
        <ToggleRow
          v-if="bluetooth.enabled"
          label="Visible"
          detail="Un téléphone peut trouver le poste"
          :on="bluetooth.visible"
          :set="setVisible"
        />
      </div>
      <SettingGroup v-if="bluetooth.enabled" title="Appareils jumelés">
        <ActionRow
          v-for="device in paired"
          :key="device.id"
          :label="device.name"
          :detail="device.detail"
          :icon="device.icon"
          :active="device.connected"
          :action="
            device.connected
              ? { label: 'Déconnecter', run: () => disconnect(device.id) }
              : { label: 'Connecter', run: () => connect(device.id) }
          "
          :ongoing="device.connected ? 'Déconnexion…' : 'Connexion…'"
          :remove="{ label: 'Oublier', run: () => forget(device.id) }"
        />
        <p v-if="!paired.length" class="note">Aucun pour l’instant.</p>
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup v-if="bluetooth.enabled" title="Ajouter un appareil">
        <template #aside>
          <BaseButton
            :icon="Search"
            :label="bluetooth.searching ? 'Recherche…' : 'Rechercher'"
            :disabled="bluetooth.searching"
            @click="run(search())"
          />
        </template>
        <ActionRow
          v-for="device in bluetooth.found"
          :key="device.id"
          :label="device.name"
          :icon="Bluetooth"
          :action="{ label: 'Jumeler', run: () => pair(device.id) }"
          ongoing="Demande envoyée…"
        />
        <p v-if="refusal" class="note refused">{{ refusal }}</p>
        <p v-else-if="!bluetooth.found.length" class="note">
          {{
            bluetooth.searching
              ? 'Gardez le téléphone allumé, réglages Bluetooth ouverts.'
              : 'Ouvrez les réglages Bluetooth du téléphone, puis lancez la recherche.'
          }}
        </p>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>
