<script setup lang="ts">
import { faultCodes } from '@e90/protocol'
import { useFaultCodes } from '../../../car'
import { DASH } from '../../../ui/format'

const { codes } = useFaultCodes()
</script>

<template>
  <p v-if="!codes?.length" class="none">{{ codes ? 'Aucun code en mémoire' : DASH }}</p>
  <ul v-else class="lines">
    <li v-for="code in codes" :key="code">
      <span class="text">{{ faultCodes[code]?.label ?? 'Code inconnu' }}</span>
      <span class="code">{{ code }}</span>
    </li>
  </ul>
</template>
