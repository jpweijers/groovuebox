<script setup lang="ts">
import HardwareButton, { type BacklightColor } from '@/components/Hardware/HardwareButton.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import type { Track } from '@/domain/track.interface.ts'

defineProps<{
  /** Draws a line around the selected track: muted and soloed tracks are lit too. */
  outlineSelected?: boolean
}>()

const { state, selectedTrack, selectTrack, isTrackSoloed } = useGroovebox()

function trackColor(track: Track): BacklightColor {
  if (isTrackSoloed(track.id)) return 'red'
  if (track.muted) return 'blue'
  return 'green'
}

function isBacklit(track: Track): boolean {
  if (track.id === selectedTrack.value.id) return true
  return isTrackSoloed(track.id) || track.muted
}
</script>

<template>
  <div class="track-grid" :class="{ 'outline-selected': outlineSelected }">
    <HardwareButton
      v-for="(track, index) in state.tracks"
      :key="index"
      :class="{ selected: track.id === selectedTrack.id }"
      :active="isBacklit(track)"
      :color="trackColor(track)"
      @tap="selectTrack(index)"
    >
      T0{{ index + 1 }}
    </HardwareButton>
  </div>
</template>

<style scoped>
.track-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.outline-selected .selected {
  outline: 1px solid var(--device-ink);
  outline-offset: -1px;
}
</style>
