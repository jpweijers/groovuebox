<script setup lang="ts">
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import type { PerformanceButton } from '@/domain/groovebox-state.interface.ts'

const PERFORMANCE_BUTTONS: { name: PerformanceButton; label: string }[] = [
  { name: 'fill', label: 'Fill' },
  { name: 'repeat', label: 'Repeat' },
  { name: 'throw', label: 'Throw' },
  { name: 'tape', label: 'Tape' },
]

const { state, holdButton, releaseButton } = useGroovebox()
</script>

<template>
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
</template>

<style scoped>
.performance-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
</style>
