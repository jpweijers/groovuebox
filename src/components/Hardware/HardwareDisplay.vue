<script setup lang="ts">
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'

defineProps<{
  track: string
  trackName: string
  wave: number[]
  /** How many bars, from the left, are at full brightness. The rest are dim. */
  lit: number
  bpm: number
  params: { name: string; value: number | string }[]
}>()

function formatTrackNumber(track: string) {
  if (Number(track) < 10) return `0${track}`
  return track
}
</script>

<template>
  <HardwareLCD>
    <div class="display">
      <div class="display__top">
        <span
          ><b>{{ formatTrackNumber(track) }}</b> {{ trackName }}</span
        >
        <span>{{ Number(bpm).toFixed(1) }} BPM</span>
      </div>

      <div class="wave">
        <i
          v-for="(bar, index) in wave"
          :style="`height: ${bar}%`"
          :class="{ dim: index >= lit }"
          :key="index"
        ></i>
      </div>

      <div class="display__params">
        <span v-for="slot in 4" :key="slot">
          {{ params[slot - 1]?.name }}<b>{{ params[slot - 1]?.value }}</b>
        </span>
      </div>
    </div>
  </HardwareLCD>
</template>

<style scoped>
.display__top,
.display__params {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  text-transform: uppercase;
}

.display__top {
  font-size: 13px;
  font-weight: 700;
}

.display__top b {
  margin-right: 10px;
  padding: 2px 5px;
  border: 1px solid currentColor;
}

.wave {
  height: 82px;
  display: flex;
  align-items: center;
  gap: 1px;
  margin: 20px 0 14px;
  border-block: 1px solid color-mix(in srgb, var(--lcd-ink) 18%, transparent);
}

.wave i {
  flex: 1;
  min-width: 0;
  background: currentColor;
  opacity: 0.82;
}

.wave i.dim {
  opacity: 0.25;
}

.display__params span {
  font-size: 9px;
  line-height: 1.45;
}

.display__params b {
  display: block;
  font-size: 11px;
}
</style>
