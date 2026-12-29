<script setup lang="ts">
/** What can be touched and what can only be read are never mixed. */
defineProps<{ nature: 'Commandes' | 'Lectures' }>()
</script>

<template>
  <div class="group">
    <h3>{{ nature }}</h3>
    <slot />
  </div>
</template>

<style scoped>
.group + .group {
  margin-top: 16px;
}
h3 {
  margin-bottom: 8px;
  font-size: 22px;
  line-height: 24px;
  font-weight: 500;
}
</style>
