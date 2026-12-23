import { STEP_COUNT } from '@/domain/steps.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import { toCompression, toMaster, toTrackParameters } from '@/domain/sound-parameters.ts'
import type { Track } from '@/domain/track.interface.ts'
import { TRACK_TYPES } from '@/domain/track-types.ts'
import type { Preset } from '@/domain/preset.interface.ts'
import { PRESETS, presetSampleUrl } from '@/domain/presets.ts'

/**
 * An empty groovebox on a preset: its samples and tempo, no steps, and every sound parameter at
 * its default. The first preset unless another is given.
 */
export function createGroovebox(preset: Preset = PRESETS[0]!): PersistedState {
  return {
    preset: preset.name,
    selectedTrack: 0,
    tempo: preset.tempo,
    tracks: TRACK_TYPES.map((trackType) => createTrack(preset, trackType)),
    compression: toCompression(),
    master: toMaster(),
  }
}

function createTrack(preset: Preset, { type, chokeGroup }: (typeof TRACK_TYPES)[number]): Track {
  return {
    id: self.crypto.randomUUID(),
    type,
    sampleUrl: presetSampleUrl(preset, type),
    steps: Array.from({ length: STEP_COUNT }, () => ({ active: false, velocity: 1 })),
    chokeGroup,
    muted: false,
    ...toTrackParameters(),
  }
}
