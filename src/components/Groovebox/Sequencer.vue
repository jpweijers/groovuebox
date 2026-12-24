<script setup lang="ts">
import { useGroovebox } from '@/composables/useGroovebox.ts'
import HardwareSequencerStep from '@/components/Hardware/HardwareSequencerStep.vue'

const { state, selectedTrack, toggleStep, setTrackVelocity } = useGroovebox()

/**
 * Per step, the position of the track that was selected when its gesture started: the gesture
 * stays on that track. Not its id, because Clear All gives every track a new one.
 */
const grabbedTracks: number[] = []

function grabbedTrackId(index: number): string {
  return state.value.tracks[grabbedTracks[index]!]!.id
}
</script>

<template>
  <section class="sequencer">
    <span class="sequencer-title">SEQUENCER</span>
    <div class="steps">
      <HardwareSequencerStep
        v-for="(step, index) in selectedTrack.steps"
        :key="index"
        :active="step.active"
        :velocity="step.velocity"
        :current="state.currentStep === index"
        :step-number="index + 1"
        @grab="grabbedTracks[index] = state.selectedTrack"
        @toggle="toggleStep(grabbedTrackId(index), index)"
        @change-velocity="(velocity) => setTrackVelocity(grabbedTrackId(index), index, velocity)"
      />
    </div>
    <div class="beat-groups">
      <div v-for="beat in 4" :key="beat" class="beat-group">
        <span class="beat-group__label">0{{ beat }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sequencer {
  position: relative;
  margin-top: 38px;
  padding: 34px 8px 4px;
  border-top: 1px solid var(--device-border);
}

.sequencer-title {
  position: absolute;
  top: -6px;
  left: 18px;
  padding: 0 8px;

  background: var(--device-ink-background);
  color: var(--device-ink-muted);
  font-size: var(--hardware-label-size);
  font-weight: var(--hardware-label-weight);
  letter-spacing: var(--hardware-label-spacing);
}

.steps {
  display: grid;
  grid-template-columns: repeat(16, minmax(0, 1fr));
  gap: 9px;
}

.beat-groups {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;

  margin-top: 10px;
}

.beat-group {
  position: relative;
  height: 14px;

  border-bottom: 1px solid var(--device-border);
}

.beat-group::before,
.beat-group::after {
  content: '';

  position: absolute;
  bottom: 0;

  width: 1px;
  height: 6px;

  background: var(--device-border);
}

.beat-group::before {
  left: 0;
}

.beat-group::after {
  right: 0;
}

.beat-group__label {
  position: absolute;

  left: 50%;
  bottom: -4px;

  padding-inline: 6px;

  transform: translateX(-50%);

  background: var(--device-ink-background);
  color: var(--device-ink-muted);
  font-weight: var(--hardware-label-weight);

  letter-spacing: var(--hardware-label-spacing);
  font:
    8px 'Courier New',
    monospace;
}
</style>
