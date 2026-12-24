<script setup lang="ts">
import { useGroovebox } from '@/composables/useGroovebox.ts'
import HardwareSection from '@/components/Hardware/HardwareSection.vue'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import TransportButtons from '@/components/Groovebox/TransportButtons.vue'
import ResetButtons from '@/components/Groovebox/ResetButtons.vue'
import { TEMPO } from '@/domain/tempo.ts'

const { state, presetTempo, setBpm } = useGroovebox()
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
      <TransportButtons />
      <ResetButtons />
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
  gap: 12px;
}
</style>
