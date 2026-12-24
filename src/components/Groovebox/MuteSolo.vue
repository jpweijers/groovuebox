<script setup lang="ts">
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'

const { selectedTrack, toggleMute, toggleSolo, isTrackSoloed } = useGroovebox()
</script>

<template>
  <div class="mode-row">
    <HardwareButton :active="selectedTrack.muted" color="blue" @tap="toggleMute(selectedTrack.id)"
      >Mute</HardwareButton
    >
    <HardwareButton
      :active="isTrackSoloed(selectedTrack.id)"
      color="red"
      @tap="toggleSolo(selectedTrack.id)"
      >Solo</HardwareButton
    >
  </div>
</template>

<style scoped>
.mode-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
</style>
