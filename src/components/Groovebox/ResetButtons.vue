<script setup lang="ts">
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'

/** Long enough that a bump doesn't wipe the groove, short enough not to feel like waiting. */
const RESET_HOLD_MS = 500

const emit = defineEmits<{
  /** After a hold that cleared or reset the groove. */
  done: []
}>()

const { resetAllTracks, resetToStartingGroove } = useGroovebox()

function clearAll(): void {
  resetAllTracks()
  emit('done')
}

function reset(): void {
  resetToStartingGroove()
  emit('done')
}
</script>

<template>
  <div class="reset-buttons">
    <HardwareButton hold :hold-ms="RESET_HOLD_MS" @hold="clearAll()">Clear All</HardwareButton>
    <HardwareButton hold :hold-ms="RESET_HOLD_MS" @hold="reset()">Reset</HardwareButton>
  </div>
</template>

<style scoped>
.reset-buttons {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
</style>
