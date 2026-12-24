<script setup lang="ts">
import HardwareSection from '@/components/Hardware/HardwareSection.vue'
import PresetPicker from '@/components/Groovebox/PresetPicker.vue'
import TrackButtons from '@/components/Groovebox/TrackButtons.vue'
import MuteSolo from '@/components/Groovebox/MuteSolo.vue'
import PerformanceButtons from '@/components/Groovebox/PerformanceButtons.vue'
</script>

<template>
  <HardwareSection class="tracks" title="Tracks">
    <PresetPicker />
    <TrackButtons />
    <MuteSolo />
    <PerformanceButtons class="performance" />
  </HardwareSection>
</template>

<style scoped>
.tracks {
  display: grid;
  align-content: start;
  gap: 22px;
}

/* These buttons act on the whole mix, not on the selected track */
.performance {
  margin-top: 10px;
}
</style>
