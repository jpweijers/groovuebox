<script lang="ts" setup>
import { computed, ref } from 'vue'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'
import { TEMPO } from '@/domain/tempo.ts'

const bpm = ref<number>(TEMPO.default)
const pitch = ref(0)

const newBpm = computed(() => {
  return Math.round(bpm.value * Math.pow(2, pitch.value / 12))
})
</script>

<template>
  <details>
    <summary>Tools</summary>
    <div>
      <h2>BPM Calculator</h2>
    </div>
    <div class="bpm-calculator">
      <span>BPM: {{ bpm }}</span>
      <span>PITCH: {{ pitch }}</span>
      <output> Adjusted BPM: {{ newBpm }} </output>
      <HardwareEncoder
        :model-value="bpm"
        :min="TEMPO.min"
        :max="TEMPO.max"
        :step="1"
        :default-value="TEMPO.default"
        @update:model-value="(val) => (bpm = val)"
      />
      <HardwareEncoder
        :model-value="pitch"
        :min="-12"
        :max="12"
        :step="1"
        :default-value="0"
        @update:model-value="(val) => (pitch = val)"
      />
    </div>
  </details>
</template>

<style scoped>
.bpm-calculator {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  justify-items: center;
  gap: 8px;
}
</style>
