<script setup lang="ts">
import { Music } from 'lucide-vue-next'
import { ref } from 'vue'

defineProps<{ src: string | null }>()

const loaded = ref<string | null>(null)
const failed = ref<string | null>(null)
</script>

<!-- The old cover leaves while the new one comes in, once it can be drawn. -->
<template>
  <div class="cover">
    <Transition name="swap">
      <img
        v-if="src && src !== failed"
        :key="src"
        class="face"
        :class="{ loaded: src === loaded }"
        :src="src"
        alt=""
        draggable="false"
        @load="loaded = src"
        @error="failed = src"
      />
      <div v-else class="face loaded none"><Music :stroke-width="1" /></div>
    </Transition>
  </div>
</template>

<style scoped>
.cover {
  position: relative;
  overflow: hidden;
  background: var(--panel);
}
.face {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.4s ease-out;
}
.face.loaded {
  opacity: 1;
}
.face.swap-enter-from,
.face.swap-leave-to {
  opacity: 0;
}
.none {
  display: grid;
  place-items: center;
  color: #54585f;
}
.none svg {
  width: 32%;
  height: 32%;
}
</style>
