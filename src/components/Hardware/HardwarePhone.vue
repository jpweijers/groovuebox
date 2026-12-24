<script setup lang="ts">
import HardwareWood from '@/components/Hardware/HardwareWood.vue'
</script>

<!-- The groovebox as big as a phone in landscape: the phone itself is the device -->
<template>
  <main class="phone">
    <HardwareWood />
    <div class="face">
      <slot />
    </div>
    <HardwareWood />
  </main>
</template>

<style scoped>
.phone {
  --hardware-label-size: 11px;
  --hardware-label-spacing: 0.04em;
  /* The layout decides how high the buttons are */
  --button-min-height: 0;
  --bar-height: 44px;
  --step-height: 48px;
  --page-height: 44px;
  --knob-scale: 1;
  --compact-gap: 8px;

  height: 100dvh;
  overflow: hidden;
  display: grid;
  /* The wood fills the strips that iOS keeps free for the notch */
  grid-template-columns:
    max(12px, env(safe-area-inset-left)) minmax(0, 1fr)
    max(12px, env(safe-area-inset-right));
  color: var(--device-ink);
  font-family: Arial, Helvetica, sans-serif;
}

/* Safari with its bars showing */
@media (max-height: 360px) {
  .phone {
    --bar-height: 38px;
    --step-height: 40px;
    --page-height: 36px;
    --knob-scale: 0.88;
    --compact-gap: 6px;
  }
}

.face {
  position: relative;
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  /* What nobody touches, like the brackets under the steps, can be in the strip that iOS keeps
     free at the bottom */
  padding: 8px 8px max(4px, calc(env(safe-area-inset-bottom) - 14px));
  background: var(--device-face-background);
  background-blend-mode: var(--device-face-blend);
  box-shadow: inset 0 1px rgb(255 255 255 / 0.09);
}
</style>
