<script setup lang="ts">
import { useGroovebox } from '@/composables/useGroovebox.ts'
import HardwareSection from '@/components/Hardware/HardwareSection.vue'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import TriangleIcon from '@/components/Hardware/TriangleIcon.vue'
import { TEMPO } from '@/domain/tempo.ts'

/** Long enough that a bump doesn't wipe the groove, short enough not to feel like waiting. */
const RESET_HOLD_MS = 500

const { state, presetTempo, setBpm, play, stop, resetAllTracks, resetToStartingGroove } =
  useGroovebox()
</script>
<template>
  <HardwareSection class="global" title="Global">
    <HardwareLCD class="tempo">{{ state.tempo }}</HardwareLCD>
    <HardwareEncoder
      :model-value="state.tempo"
      :default-value="presetTempo"
      :min="TEMPO.min"
      :max="TEMPO.max"
      :step="1"
      @update:model-value="(bpm) => setBpm(bpm)"
    />
    <div class="transport">
      <HardwareButton @click="stop()">■ STOP</HardwareButton>
      <HardwareButton :active="state.isPlaying" class="play" @click="play()"
        ><TriangleIcon direction="right" /> PLAY</HardwareButton
      >
      <HardwareButton hold :hold-ms="RESET_HOLD_MS" @hold="resetAllTracks()"
        >Clear All</HardwareButton
      >
      <HardwareButton hold :hold-ms="RESET_HOLD_MS" @hold="resetToStartingGroove()"
        >Reset</HardwareButton
      >
    </div>
  </HardwareSection>
</template>

<style scoped>
.global {
  display: grid;
  align-content: start;
  gap: 22px;
}

.tempo {
  text-align: center;
}

.transport {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.play {
  color: #9fe08f;
}
</style>
