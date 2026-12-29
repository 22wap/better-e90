<script setup lang="ts">
import { Music } from 'lucide-vue-next'
import { shallowRef, watch } from 'vue'

const props = defineProps<{ src: string | null }>()

/** Past this, a cover slow to come leaves its place to none: the one before belongs to another song. */
const PATIENCE_MS = 2000

/** undefined: not known yet. */
const shown = shallowRef<string | null>()

async function isDrawable(src: string) {
  const image = new Image()
  image.src = src
  return image.decode().then(
    () => true,
    () => false,
  )
}

watch(
  () => props.src,
  async (src, _, onCleanup) => {
    if (!src) {
      shown.value = null
      return
    }
    const patience = setTimeout(() => (shown.value = null), PATIENCE_MS)
    let wanted = true
    onCleanup(() => {
      wanted = false
      clearTimeout(patience)
    })
    const drawable = await isDrawable(src)
    if (!wanted) return
    clearTimeout(patience)
    shown.value = drawable ? src : null
  },
  { immediate: true },
)
</script>

<!-- A cover only comes in once it can be drawn, over the one before. -->
<template>
  <div class="cover">
    <Transition name="swap">
      <img v-if="shown" :key="shown" class="face" :src="shown" alt="" draggable="false" />
      <div v-else-if="shown === null" class="face none"><Music :stroke-width="1" /></div>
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
}
.swap-enter-active,
.swap-leave-active {
  transition: opacity 0.4s ease-out;
}
.swap-enter-from,
.swap-leave-to {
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
