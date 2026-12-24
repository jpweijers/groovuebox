<script setup lang="ts">
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import TriangleIcon from '@/components/Hardware/TriangleIcon.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'

const { state, nextPreset, previousPreset } = useGroovebox()
</script>

<template>
  <div class="preset">
    <HardwareButton class="preset__arrow" aria-label="Previous preset" @tap="previousPreset()"
      ><TriangleIcon direction="left"
    /></HardwareButton>
    <HardwareLCD class="preset__name">{{ state.preset }}</HardwareLCD>
    <HardwareButton class="preset__arrow" aria-label="Next preset" @tap="nextPreset()"
      ><TriangleIcon direction="right"
    /></HardwareButton>
  </div>
</template>

<style scoped>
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
  padding: 10px var(--preset-name-padding, 12px);
  align-content: center;
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
