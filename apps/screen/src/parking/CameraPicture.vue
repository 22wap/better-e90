<script setup lang="ts">
import type { RearCamera } from '@e90/protocol'

defineProps<{ camera: RearCamera }>()
</script>

<!-- 1280 × 720, whatever the camera gives. -->
<template>
  <div class="picture">
    <img v-if="camera.kind === 'stream'" :src="camera.address" alt="" />
  </div>
</template>

<style scoped>
.picture {
  width: 1280px;
  height: 720px;
}
</style>
