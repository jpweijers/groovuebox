<script setup lang="ts">
import { compressionCurve } from '@/audio/compression.ts'
import { toMixPoints } from '@/audio/mix-wave.ts'
import HardwareDisplay from '@/components/Hardware/HardwareDisplay.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import { useMixWave } from '@/composables/useMixWave.ts'
import { useWaveform } from '@/composables/useWaveform.ts'
import { computed, ref, shallowReactive } from 'vue'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import { sampleName } from '@/domain/track-types.ts'
import {
  COMPRESSION_PARAMETERS,
  MASTER_PARAMETERS,
  TRACK_PARAMETERS,
  formatValue,
  type CompressionParameterName,
  type MasterParameterName,
  type SoundParameter,
  type TrackParameterName,
  type TrackParameters,
} from '@/domain/sound-parameters.ts'

interface Knob {
  parameter: SoundParameter
  value: number | string
  set: (value: number | string) => void
}

interface Page {
  name: string
  global?: boolean
  knobs: Knob[]
}

const { visible = true, compact } = defineProps<{
  /** Whether the display can be seen: hidden, it does no work. */
  visible?: boolean
  /** For a small screen: fills the height it gets, with the pages in one row. */
  compact?: boolean
}>()

const KNOBS_PER_PAGE = 4

const { state, selectedTrack, setTrackParameter, setCompressionParameter, setMasterParameter } =
  useGroovebox()

const pages = computed<Page[]>(() => [
  { name: 'Mix', knobs: trackKnobs('volume', 'pan', 'reverb') },
  { name: 'Sound I', knobs: trackKnobs('pitch', 'filter', 'distortion') },
  { name: 'Sound II', knobs: trackKnobs('delay', 'delayFeedback', 'delayDivision') },
  { name: 'ENV', knobs: trackKnobs('attack', 'hold', 'decay') },
  { name: 'CRUSH', knobs: trackKnobs('bitDepth', 'sampleRateReduction') },
  {
    name: 'COMP',
    global: true,
    knobs: compressionKnobs('threshold', 'ratio', 'release', 'makeup'),
  },
  {
    name: 'MASTER',
    global: true,
    knobs: masterKnobs('djFilter', 'crackle', 'wobble', 'pump'),
  },
  { name: 'Timing', knobs: trackKnobs('swing', 'swingDivision', 'offset', 'bars') },
])

const pageName = ref('Sound I')
const page = computed(() => pages.value.find(({ name }) => name === pageName.value)!)

/**
 * Per knob, the position of the track that was selected when its gesture started: the gesture
 * stays on that track. Not its id, because Clear All gives every track a new one.
 */
const grabbedTracks = new Map<SoundParameter, number>()

/** The knobs with a finger on them. */
const heldKnobs = shallowReactive(new Set<SoundParameter>())

const heldSlots = computed(() =>
  page.value.knobs.flatMap(({ parameter }, index) => (heldKnobs.has(parameter) ? [index] : [])),
)

function grab({ parameter }: Knob): void {
  grabbedTracks.set(parameter, state.value.selectedTrack)
  heldKnobs.add(parameter)
}

function trackKnobs(...names: TrackParameterName[]): Knob[] {
  return names.map((name) => ({
    parameter: TRACK_PARAMETERS[name],
    value: selectedTrack.value[name],
    set: (value) =>
      setTrackParameter(
        state.value.tracks[grabbedTracks.get(TRACK_PARAMETERS[name])!]!.id,
        name,
        value as TrackParameters[typeof name],
      ),
  }))
}

function compressionKnobs(...names: CompressionParameterName[]): Knob[] {
  return names.map((name) => ({
    parameter: COMPRESSION_PARAMETERS[name],
    value: state.value.compression[name],
    set: (value) => setCompressionParameter(name, Number(value)),
  }))
}

function masterKnobs(...names: MasterParameterName[]): Knob[] {
  return names.map((name) => ({
    parameter: MASTER_PARAMETERS[name],
    value: state.value.master[name],
    set: (value) => setMasterParameter(name, Number(value)),
  }))
}

/** Encoders only turn through numbers, so a choice is represented by its position in the list. */
function encoderProps({ parameter, value }: Knob) {
  if (parameter.kind === 'choice') {
    return {
      modelValue: parameter.choices.indexOf(value),
      defaultValue: parameter.choices.indexOf(parameter.default),
      min: 0,
      max: parameter.choices.length - 1,
      step: 1,
    }
  }

  return {
    modelValue: Number(value),
    defaultValue: parameter.default,
    min: parameter.min,
    max: parameter.max,
    step: parameter.step,
    mode: parameter.scale,
  }
}

function turn({ parameter, set }: Knob, encoderValue: number): void {
  set(parameter.kind === 'choice' ? parameter.choices[encoderValue]! : encoderValue)
}

const params = computed(() =>
  page.value.knobs.map(({ parameter, value }) => ({
    name: parameter.label,
    value: formatValue(parameter, value),
  })),
)

const trackNumber = computed(() =>
  page.value.global ? 'G' : Number(state.value.selectedTrack + 1).toString(),
)

/** The sample's file name, pack-style, or the track's type when it has no sample. */
const trackName = computed(() => {
  if (page.value.global) return 'Global'

  return sampleName(selectedTrack.value)
})

const { bars: wave, lit } = useWaveform(
  () => (visible && !page.value.global ? selectedTrack.value : null),
  () => state.value.currentHits[selectedTrack.value.id],
)

const curve = computed(() => {
  if (!page.value.global) return undefined

  const { threshold, ratio, makeup } = state.value.compression
  return compressionCurve(threshold, ratio, makeup)
})

const { columns } = useMixWave(
  () => visible && (page.value.global ?? false),
  () => state.value.isPlaying,
  () => state.value.compression,
)
const mix = computed(() => (page.value.global ? toMixPoints(columns.value) : undefined))
</script>

<template>
  <div class="parameters" :class="{ compact }">
    <HardwareDisplay
      :track="trackNumber"
      :trackName="trackName"
      :wave="wave"
      :lit="lit"
      :curve="curve"
      :mix="mix"
      :bpm="state.tempo"
      :params="params"
      :compact="compact"
      :held="heldSlots"
    />

    <div
      v-for="{ name, knobs } in pages"
      v-show="name === pageName"
      :key="name"
      class="encoder-row"
    >
      <HardwareEncoder
        v-for="knob in knobs"
        :key="knob.parameter.label"
        v-bind="encoderProps(knob)"
        @grab="grab(knob)"
        @release="heldKnobs.delete(knob.parameter)"
        @update:model-value="(value) => turn(knob, value)"
      />
      <HardwareEncoder
        v-for="unused in KNOBS_PER_PAGE - knobs.length"
        :key="unused"
        :default-value="0"
        :model-value="0"
      />
    </div>

    <div class="pages">
      <HardwareButton
        v-for="{ name } in pages"
        :key="name"
        :active="name === pageName"
        @tap="pageName = name"
      >
        {{ name }}
      </HardwareButton>
    </div>
  </div>
</template>

<style scoped>
.parameters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}

.encoder-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 24px;
}

.pages {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.parameters.compact {
  height: 100%;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr) auto auto;
  gap: var(--compact-gap, 8px);
}

/* A knob is 66px high */
.compact .encoder-row > * {
  height: calc(66px * var(--knob-scale, 1));
  transform: scale(var(--knob-scale, 1));
  transform-origin: top;
}

.compact .pages {
  grid-template-columns: repeat(8, minmax(0, 1fr));
  grid-auto-rows: var(--page-height, 44px);
  gap: 6px;
  /* Room for the depth of the buttons */
  margin-bottom: 4px;
}

.compact .pages > * {
  min-height: 0;
  padding: 0 2px;
}
</style>
