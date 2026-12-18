<script setup lang="ts">
import { useFullscreen, useMediaQuery } from '@vueuse/core'
import { computed } from 'vue'

// The whole page goes fullscreen (VueUse's default target is the document's <html>).
const { isSupported, isFullscreen, toggle } = useFullscreen()

const fullscreenMode = useMediaQuery('(display-mode: fullscreen)')
const standaloneMode = useMediaQuery('(display-mode: standalone)')

// Installed as an app there are no browser bars to hide. Chrome also matches
// `display-mode: fullscreen` while this button's own fullscreen is on: then it stays, to leave it.
const installed = computed(
  () => standaloneMode.value || (fullscreenMode.value && !isFullscreen.value),
)
const shown = computed(() => isSupported.value && !installed.value)
</script>

<template>
  <button
    v-if="shown"
    type="button"
    class="fullscreen-button"
    :aria-label="isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
    @click="toggle"
  >
    {{ isFullscreen ? '✕' : '⛶' }}
  </button>
</template>

<style scoped>
/* Off the device, in the scene's top-right corner, inside its safe-area padding */
.fullscreen-button {
  position: absolute;
  z-index: 10;
  top: max(12px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 0.12);
  border-radius: 8px;
  background: rgb(255 255 255 / 0.04);
  color: var(--device-ink-muted);
  font-size: 18px;
  line-height: 1;
  opacity: 0.5;
  cursor: pointer;
  touch-action: manipulation;
}

.fullscreen-button:hover,
.fullscreen-button:focus-visible {
  opacity: 0.9;
}
</style>
