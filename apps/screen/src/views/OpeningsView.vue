<script setup lang="ts">
import { useAlarm, useBoot, useDoors, useLock, useMirrors, type LockState } from '../car'
import ActionButton from '../ui/ActionButton.vue'
import FactRow from '../ui/FactRow.vue'
import PanelGroup from '../ui/PanelGroup.vue'
import PanelSection from '../ui/PanelSection.vue'
import WindowControl from './WindowControl.vue'

const lockNames: Record<LockState, string> = {
  unlocked: 'Déverrouillée',
  driverOnly: 'Conducteur seul',
  locked: 'Verrouillée',
  secured: 'Condamnée',
}
const alarmNames = { off: 'Coupée', armed: 'Armée', triggered: 'Déclenchée' }

const { frontLeft, frontRight, rearLeft, rearRight, bonnet, boot } = useDoors()
const { openIt } = useBoot()
const { state: lock, locked, lock: lockCar, unlock, unlockDriver } = useLock()
const { state: alarm } = useAlarm()
const { folded, fold } = useMirrors()

const door = (open: boolean | null) => (open === null ? null : open ? 'Ouverte' : 'Fermée')
const lid = (open: boolean | null) => (open === null ? null : open ? 'Ouvert' : 'Fermé')
</script>

<template>
  <PanelGroup nature="Commandes">
    <PanelSection :columns="2" class="windows">
      <WindowControl label="Conducteur" name="frontLeft" />
      <WindowControl label="Passager" name="frontRight" />
      <WindowControl label="Arr. gauche" name="rearLeft" />
      <WindowControl label="Arr. droite" name="rearRight" />
    </PanelSection>
    <PanelSection :columns="3">
      <ActionButton label="Verrouiller" :active="locked" :action="lockCar" />
      <ActionButton label="Déverrouiller" :active="lock && lock === 'unlocked'" :action="unlock" />
      <ActionButton label="Conducteur seul" :active="lock && lock === 'driverOnly'" :action="unlockDriver" />
      <ActionButton label="Ouvrir le coffre" :action="openIt" />
      <ActionButton class="mirrors" label="Rétroviseurs rabattus" :active="folded" :action="() => fold(!folded)" />
    </PanelSection>
  </PanelGroup>
  <PanelGroup nature="Lectures">
    <PanelSection :columns="2" class="facts">
      <FactRow label="Porte conducteur" :value="door(frontLeft)" :warn="frontLeft === true" />
      <FactRow label="Porte passager" :value="door(frontRight)" :warn="frontRight === true" />
      <FactRow label="Porte arrière gauche" :value="door(rearLeft)" :warn="rearLeft === true" />
      <FactRow label="Porte arrière droite" :value="door(rearRight)" :warn="rearRight === true" />
      <FactRow label="Coffre" :value="lid(boot)" :warn="boot === true" />
      <FactRow label="Capot" :value="lid(bonnet)" :warn="bonnet === true" />
      <FactRow label="Voiture" :value="lock && lockNames[lock]" />
      <FactRow label="Alarme" :value="alarm && alarmNames[alarm]" :warn="alarm === 'triggered'" />
    </PanelSection>
  </PanelGroup>
</template>

<style scoped>
.windows {
  gap: 8px 20px;
}
.mirrors {
  grid-column: span 2;
}
.facts {
  gap: 6px 36px;
}
</style>
