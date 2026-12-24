<script setup lang="ts">
import { computed } from 'vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import HardwareSequencerStep from '@/components/Hardware/HardwareSequencerStep.vue'

defineProps<{
  /** For a small screen: no title or step numbers, and more space between the beats. */
  compact?: boolean
}>()

const { state, selectedTrack, toggleStep, setTrackVelocity } = useGroovebox()

const STEPS_PER_BEAT = 4

/** The steps grouped by beat, each with its place in the whole sequence. */
const beats = computed(() => {
  const steps = selectedTrack.value.steps.map((step, index) => ({ step, index }))
  return Array.from({ length: steps.length / STEPS_PER_BEAT }, (_, beat) =>
    steps.slice(beat * STEPS_PER_BEAT, (beat + 1) * STEPS_PER_BEAT),
  )
})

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
  <section class="sequencer" :class="{ compact }">
    <span class="sequencer-title">SEQUENCER</span>
    <div class="steps">
      <div v-for="(beat, beatIndex) in beats" :key="beatIndex" class="beat">
        <HardwareSequencerStep
          v-for="{ step, index } in beat"
          :key="index"
          :active="step.active"
          :velocity="step.velocity"
          :current="state.currentStep === index"
          :step-number="index + 1"
          :compact="compact"
          @grab="grabbedTracks[index] = state.selectedTrack"
          @toggle="toggleStep(grabbedTrackId(index), index)"
          @change-velocity="(velocity) => setTrackVelocity(grabbedTrackId(index), index, velocity)"
        />
      </div>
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
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
}

.beat {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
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

.compact {
  margin: 0;
  padding: 0;
  border: 0;
}

.compact .sequencer-title {
  display: none;
}

/* More space between the beats than between the steps, so that the groups of 4 stand out */
.compact .steps,
.compact .beat-groups {
  gap: 14px;
}

.compact .beat {
  gap: 4px;
}

.compact .beat-groups {
  /* Below the depth of the steps */
  margin: 9px 0 5px;
}

.compact .beat-group {
  height: 6px;
}
</style>
