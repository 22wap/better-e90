<script setup lang="ts">
defineProps<{ title: string }>()
defineEmits<{ close: [] }>()
</script>

<template>
  <aside>
    <header>
      <h2>{{ title }}</h2>
      <button type="button" aria-label="Fermer la page" @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4 4 20" /></svg>
      </button>
    </header>
    <div class="body"><slot /></div>
  </aside>
</template>

<style scoped>
aside {
  position: absolute;
  top: 0;
  right: 0;
  bottom: calc(var(--bar-height) + var(--rev-height));
  display: flex;
  flex-direction: column;
  width: var(--panel-width);
  border-left: 1px solid var(--line);
  background: var(--panel);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 64px;
  padding-left: 28px;
}
h2 {
  font-size: 34px;
  font-weight: 500;
}
button {
  width: 84px;
  height: 64px;
}
button:active {
  color: var(--amber);
}
svg {
  width: 30px;
  height: 30px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
}
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0 28px 10px;
}
</style>
