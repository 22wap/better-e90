<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<!-- `aside`: one action about the whole group, at the end of its title. -->
<template>
  <section>
    <header>
      <h2>{{ title }}</h2>
      <slot name="aside" />
    </header>
    <slot />
  </section>
</template>

<style scoped>
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--touch);
  margin-bottom: 12px;
}
h2 {
  font-size: 30px;
  font-weight: 500;
}
</style>
