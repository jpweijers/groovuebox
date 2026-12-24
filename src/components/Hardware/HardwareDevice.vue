<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useFitScale } from '@/composables/useFitScale.ts'
import FullscreenButton from '@/components/FullscreenButton.vue'
import HardwareWood from '@/components/Hardware/HardwareWood.vue'

const scene = useTemplateRef<HTMLElement>('scene')
const device = useTemplateRef<HTMLElement>('device')
const fit = useFitScale(scene, device)
const version = __APP_VERSION__
</script>

<template>
  <main ref="scene" class="scene">
    <FullscreenButton />
    <div class="fit" :style="{ width: `${fit.width.value}px`, height: `${fit.height.value}px` }">
      <section ref="device" class="device" :style="{ transform: `scale(${fit.scale.value})` }">
        <div class="top-shell">
          <HardwareWood class="wood--left" />
          <div class="face">
            <span class="screw screw--tl"></span>
            <span class="screw screw--tr"></span>
            <span class="screw screw--bl"></span>
            <span class="screw screw--br"></span>

            <div class="header">
              <strong>GROOVUEBOX</strong><span>super beatmaker v{{ version }}</span>
            </div>

            <slot />
          </div>
          <HardwareWood class="wood--right" />
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
* {
  box-sizing: border-box;
}

.scene {
  position: relative;
  height: 100dvh;
  overflow: hidden;
  display: grid;
  place-items: center;
  padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  background: radial-gradient(
    circle at 50% 20%,
    var(--scene-highlight) 0,
    var(--scene-mid) 42%,
    var(--scene-edge) 100%
  );
  color: var(--device-ink);
  font-family: Arial, Helvetica, sans-serif;
}

/* Takes the scaled size, so the device's unscaled layout box doesn't count */
.fit {
  position: relative;
}

.device {
  position: relative;
  width: 1180px;
  transform-origin: top left;
}

/* The shadow on a layer of its own: repaints inside the device don't redraw it */
.device::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  border-radius: var(--radius-shell);
  box-shadow: 0 34px 28px rgb(0 0 0 / 0.52);
  will-change: transform;
}

.top-shell {
  display: grid;
  grid-template-columns: 42px 1fr 42px;
  align-items: stretch;
}

.face {
  position: relative;
  z-index: 2;
  padding: 28px 32px 36px;
  background: var(--device-face-background);
  background-blend-mode: var(--device-face-blend);
  box-shadow:
    inset 0 1px rgb(255 255 255 / 0.09),
    inset -1px -2px rgb(0 0 0 / 0.3);
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding-bottom: 18px;
  border-bottom: 1px solid rgb(255 255 255 / 0.08);
}

.header strong {
  font-size: 24px;
  letter-spacing: 0.08em;
}

.header span {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--device-ink-muted);
}

.wood--left {
  border-radius: var(--radius-shell) 0 0 var(--radius-shell);
}

.wood--right {
  border-radius: 0 var(--radius-shell) var(--radius-shell) 0;
}

.screw {
  position: absolute;
  z-index: 5;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, var(--screw-highlight), var(--screw-face) 68%);
  box-shadow: inset 0 0 2px #000;
}

.screw::after {
  content: '';
  position: absolute;
  left: 2px;
  right: 2px;
  top: 5px;
  height: 1px;
  background: var(--screw-slot);
  transform: rotate(-25deg);
}

.screw--tl {
  top: 13px;
  left: 13px;
}

.screw--tr {
  top: 13px;
  right: 13px;
}

.screw--bl {
  bottom: 13px;
  left: 13px;
}

.screw--br {
  bottom: 13px;
  right: 13px;
}
</style>
