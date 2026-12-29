<script setup lang="ts">
defineProps<{ columns: number }>()
</script>

<template>
  <section :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"><slot /></section>
</template>

<style scoped>
section {
  display: grid;
  align-items: center;
  gap: 8px;
}
section + section {
  margin-top: 14px;
}
</style>
