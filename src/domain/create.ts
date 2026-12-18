import { TEMPO } from '@/domain/tempo.ts'
import { STEP_COUNT } from '@/domain/steps.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import { toCompression, toTrackParameters } from '@/domain/sound-parameters.ts'
import type { Track } from '@/domain/track.interface.ts'
import { TRACK_TYPES } from '@/domain/track-types.ts'
import { PRESETS, presetSampleUrl } from '@/domain/presets.ts'

const STARTING_PRESET = PRESETS[0]!

export function createGroovebox(): PersistedState {
  return {
    preset: STARTING_PRESET.name,
    selectedTrack: 0,
    tempo: TEMPO.default,
    tracks: TRACK_TYPES.map(createTrack),
    compression: toCompression(),
  }
}

function createTrack({ type, chokeGroup }: (typeof TRACK_TYPES)[number]): Track {
  return {
    id: self.crypto.randomUUID(),
    type,
    sampleUrl: presetSampleUrl(STARTING_PRESET, type),
    steps: Array.from({ length: STEP_COUNT }, () => ({ active: false, velocity: 1 })),
    chokeGroup,
    muted: false,
    ...toTrackParameters(),
  }
}
