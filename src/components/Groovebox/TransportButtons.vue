<script setup lang="ts">
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import TriangleIcon from '@/components/Hardware/TriangleIcon.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'

const { state, play, stop } = useGroovebox()
</script>

<template>
  <div class="transport-buttons">
    <HardwareButton @tap="stop()">■ STOP</HardwareButton>
    <HardwareButton :active="state.isPlaying" class="play" @tap="play()"
      ><TriangleIcon direction="right" /> PLAY</HardwareButton
    >
  </div>
</template>

<style scoped>
.transport-buttons {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.play {
  color: #9fe08f;
}
</style>
