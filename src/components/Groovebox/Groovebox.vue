<script setup lang="ts">
import HardwareDevice from '@/components/Hardware/HardwareDevice.vue'
import Tracks from '@/components/Groovebox/Tracks.vue'
import Parameters from '@/components/Groovebox/Parameters.vue'
import Global from '@/components/Groovebox/Global.vue'
import Sequencer from '@/components/Groovebox/Sequencer.vue'
</script>

<template>
  <HardwareDevice>
    <div class="upper">
      <Tracks />
      <Parameters />
      <Global />
    </div>
    <div class="lower">
      <Sequencer />
    </div>
  </HardwareDevice>
</template>

<style scoped>
.upper {
  display: grid;
  /* minmax(0, …): content never widens a column */
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.8fr) minmax(0, 0.8fr);
  gap: 30px;
  margin-top: 28px;
}
</style>
