<script setup lang="ts">
/** The same properties as the lucide icons it stands among. */
defineProps<{ size: number }>()
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 1.5 L16 7 H8 Z" fill="currentColor" />
    <path d="M7.5 22 V11.5 L16.5 22 V11.5" />
  </svg>
</template>
