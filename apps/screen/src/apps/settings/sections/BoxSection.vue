<script setup lang="ts">
import { CircleCheck, CircleMinus, CircleX, LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import { computed } from 'vue'
import { useBox, type Silence, type SignalFamily } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import { useBoxTest } from '../box-test'
import SettingGroup from '../controls/SettingGroup.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const { status, identity, known, received, missing } = useBox()
const { lines, running, start } = useBoxTest()

const statusTexts = {
  online: 'En liaison',
  connecting: 'Pas de réponse, nouvel essai chaque seconde',
  incompatible: 'Version incompatible',
}
const icons = {
  ok: CircleCheck,
  warning: TriangleAlert,
  failed: CircleX,
  skipped: CircleMinus,
  running: LoaderCircle,
  waiting: CircleMinus,
}

const silences: Record<Silence, string> = {
  fault: 'Devraient arriver',
  notFitted: 'Pas installés',
  ignitionOff: 'Au repos, contact coupé',
  asleep: 'Au repos, voiture endormie',
}
const families: Record<SignalFamily, string> = {
  power: 'Alimentation',
  drive: 'Conduite',
  engine: 'Moteur',
  body: 'Carrosserie',
  lights: 'Éclairage',
  climate: 'Climatisation',
  environment: 'Environnement',
  trip: 'Trajet',
  alerts: 'Alertes',
  controls: 'Boutons',
  parking: 'Stationnement',
}
const summary = computed(() => (status.value === 'online' ? `${received.value} reçus sur ${known}` : ''))
</script>

<template>
  <TwoColumns>
    <template #left>
      <SettingGroup :title="identity?.name ?? 'Boîtier'">
        <template #aside><BaseButton :label="running ? 'Test en cours…' : 'Tester'" :disabled="running" @click="start" /></template>
        <p class="status" :class="status">
          {{ statusTexts[status] }}<template v-if="identity && status !== 'connecting'">, version {{ identity.software }}</template>
        </p>
        <ol>
          <li v-for="line in lines" :key="line.label" :class="line.state">
            <component :is="icons[line.state]" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
            <span class="label">{{ line.label }}</span>
            <span class="text">{{ line.text }}</span>
          </li>
        </ol>
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup title="Signaux manquants">
        <template #aside
          ><span class="summary">{{ summary }}</span></template
        >
        <p v-if="status !== 'online'" class="note">Inconnus sans liaison avec le boîtier.</p>
        <p v-else-if="!missing.length" class="note">Aucun : la voiture donne tout.</p>
        <template v-else>
          <section v-for="group in missing" :key="group.silence" class="missing" :class="group.silence">
            <h3>
              {{ silences[group.silence] }} <span>{{ group.count }}</span>
            </h3>
            <dl v-for="{ family, labels } in group.families" :key="family">
              <dt>{{ families[family] }}</dt>
              <dd v-for="label in labels" :key="label">{{ label }}</dd>
            </dl>
          </section>
        </template>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>

<style scoped>
.status,
.summary {
  color: var(--text-dim);
}
.status {
  padding-bottom: var(--space-3);
}
.status.connecting,
.status.incompatible {
  color: var(--red);
}
ol {
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 68px;
  border-top: 1px solid var(--line);
}
.label {
  flex: none;
  width: 170px;
  font-weight: 500;
}
.text {
  line-height: 1.1;
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.waiting,
.skipped .text {
  color: var(--text-dim);
}
.waiting .icon {
  opacity: 0.4;
}
.ok .icon {
  color: var(--text);
}
.warning .icon,
.warning .text {
  color: var(--amber);
}
.failed .icon,
.failed .text {
  color: var(--red);
}
.running .icon {
  animation: turn 0.9s linear infinite;
}
@keyframes turn {
  to {
    transform: rotate(1turn);
  }
}
.missing + .missing {
  margin-top: var(--space-4);
}
h3 {
  padding: 18px 0;
  border-top: 1px solid var(--line);
  font-size: inherit;
  font-weight: 500;
}
.fault h3 {
  color: var(--amber);
}
h3 span {
  margin-left: var(--space-1);
  font-weight: 400;
}
dl {
  display: grid;
  grid-template-columns: 170px 1fr;
  gap: 6px var(--space-2);
  padding-bottom: var(--space-3);
  font-size: 23px;
}
dt {
  color: var(--text-dim);
}
dd {
  grid-column: 2;
  margin: 0;
  color: var(--text-dim);
}
.fault dd {
  color: var(--text);
}
</style>
