<script setup lang="ts">
import { computed } from 'vue'
import { halveBars } from '@/audio/waveform.ts'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import HardwareWave from '@/components/Hardware/HardwareWave.vue'
import MuteSolo from '@/components/Groovebox/MuteSolo.vue'
import PerformanceButtons from '@/components/Groovebox/PerformanceButtons.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import { useWaveform } from '@/composables/useWaveform.ts'
import { MASTER_PARAMETERS, formatValue } from '@/domain/sound-parameters.ts'
import { sampleName } from '@/domain/track-types.ts'

const { djFilter } = MASTER_PARAMETERS

const { state, selectedTrack, setMasterParameter } = useGroovebox()

const { bars, lit } = useWaveform(
  () => selectedTrack.value,
  () => state.value.currentHits[selectedTrack.value.id],
)

/** The strip is too narrow for all the bars. */
const stripBars = computed(() => halveBars(bars.value))
</script>

<template>
  <div class="perform">
    <HardwareLCD class="strip">
      <b class="strip__number">0{{ state.selectedTrack + 1 }}</b>
      <span class="strip__name">{{ sampleName(selectedTrack) }}</span>
      <HardwareWave class="strip__wave" :bars="stripBars" :lit="lit / 2" />
    </HardwareLCD>

    <PerformanceButtons class="pads" />

    <div class="side">
      <MuteSolo class="mute-solo" />
      <div class="filter">
        <HardwareLCD class="filter__value"
          ><small>{{ djFilter.label }}</small
          >{{ formatValue(djFilter, state.master.djFilter) }}</HardwareLCD
        >
        <HardwareEncoder
          :model-value="state.master.djFilter"
          :default-value="djFilter.default"
          :min="djFilter.min"
          :max="djFilter.max"
          :step="djFilter.step"
          @update:model-value="(value) => setMasterParameter('djFilter', value)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.perform {
  min-height: 0;
  display: grid;
  grid-template: 36px minmax(0, 1fr) / minmax(0, 1fr) 162px;
  gap: 8px 10px;
}

.perform .strip {
  grid-column: 1 / -1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 10px;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  white-space: nowrap;
}

.strip__number {
  padding: 1px 5px;
  border: 1px solid currentColor;
}

.strip .strip__wave {
  margin-left: 6px;
}

.perform .pads {
  --hardware-label-size: 17px;

  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.side {
  min-height: 0;
  display: grid;
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.side .mute-solo {
  gap: 10px;
}

.filter {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  gap: 10px;
}

.filter .filter__value {
  height: 54px;
  display: grid;
  place-content: center;
  padding: 0;
  text-align: center;
  white-space: nowrap;
  font-size: 15px;
}

.filter__value small {
  font-size: 10px;
}
</style>
