<script setup lang="ts">
import HardwareSection from '@/components/Hardware/HardwareSection.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import HardwareButton, { type BacklightColor } from '@/components/Hardware/HardwareButton.vue'
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import TriangleIcon from '@/components/Hardware/TriangleIcon.vue'
import type { Track } from '@/domain/track.interface.ts'
import type { PerformanceButton } from '@/domain/groovebox-state.interface.ts'

const PERFORMANCE_BUTTONS: { name: PerformanceButton; label: string }[] = [
  { name: 'fill', label: 'Fill' },
  { name: 'repeat', label: 'Repeat' },
  { name: 'throw', label: 'Throw' },
  { name: 'tape', label: 'Tape' },
]

const {
  state,
  selectedTrack,
  selectTrack,
  toggleMute,
  toggleSolo,
  isTrackSoloed,
  nextPreset,
  previousPreset,
  holdButton,
  releaseButton,
} = useGroovebox()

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
  <HardwareSection class="tracks" title="Tracks">
    <div class="preset">
      <HardwareButton class="preset__arrow" aria-label="Previous preset" @click="previousPreset()"
        ><TriangleIcon direction="left"
      /></HardwareButton>
      <HardwareLCD class="preset__name">{{ state.preset }}</HardwareLCD>
      <HardwareButton class="preset__arrow" aria-label="Next preset" @click="nextPreset()"
        ><TriangleIcon direction="right"
      /></HardwareButton>
    </div>
    <div class="track-grid">
      <HardwareButton
        v-for="(track, index) in state.tracks"
        :key="index"
        :active="isBacklit(track)"
        :color="trackColor(track)"
        @click="selectTrack(index)"
      >
        T0{{ index + 1 }}
      </HardwareButton>
    </div>
    <div class="mode-row">
      <HardwareButton
        :active="selectedTrack.muted"
        color="blue"
        @click="toggleMute(selectedTrack.id)"
        >Mute</HardwareButton
      >
      <HardwareButton
        :active="isTrackSoloed(selectedTrack.id)"
        color="red"
        @click="toggleSolo(selectedTrack.id)"
        >Solo</HardwareButton
      >
    </div>
    <div class="performance-row">
      <HardwareButton
        v-for="{ name, label } in PERFORMANCE_BUTTONS"
        :key="name"
        momentary
        :active="state.heldButtons.includes(name)"
        color="amber"
        @press="holdButton(name)"
        @release="releaseButton(name)"
        >{{ label }}</HardwareButton
      >
    </div>
  </HardwareSection>
</template>

<style scoped>
.tracks {
  display: grid;
  align-content: start;
  gap: 22px;
}

.track-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.mode-row,
.performance-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

/* The buttons under it act on the whole mix, not on the selected track */
.performance-row {
  margin-top: 10px;
}

.preset {
  display: grid;
  /* The same columns as the track buttons below: the arrows are as wide as T01 to T08 */
  grid-template-columns: repeat(4, 1fr);
  align-items: center;
  gap: 12px;
}

.preset .preset__arrow {
  font-size: 18px;
}

.preset__name {
  grid-column: span 2;
  min-width: 0;
  padding: 10px 12px;
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
