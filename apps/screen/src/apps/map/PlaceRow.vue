<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{ icon: Component; name: string; detail?: string | null; aside?: string | null }>()
</script>

<template>
  <button type="button" class="place">
    <component :is="icon" class="icon" :size="30" :stroke-width="1.75" />
    <span class="words">
      <span class="name">{{ name }}</span>
      <span v-if="detail" class="detail">{{ detail }}</span>
    </span>
    <span v-if="aside" class="aside">{{ aside }}</span>
  </button>
</template>

<style scoped>
.place {
  display: flex;
  align-items: center;
  gap: 20px;
  width: 100%;
  height: 88px;
  padding: 0 var(--space-1);
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.place:active {
  background: var(--panel);
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.words {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.name,
.detail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.name {
  font-size: 28px;
}
.detail,
.aside {
  color: var(--text-dim);
  font-size: 22px;
}
</style>
