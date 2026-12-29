<template>
  <div class="columns">
    <div class="column"><slot name="left" /></div>
    <div class="column"><slot name="right" /></div>
  </div>
</template>

<style scoped>
.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-5);
  height: 100%;
}
.column {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  padding: var(--space-3) 0 var(--space-4);
}
</style>
