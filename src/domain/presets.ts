import { STEP_COUNT } from '@/domain/steps.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import type { Preset } from '@/domain/preset.interface.ts'
import { boomBap } from '@/domain/presets/boom-bap.ts'
import { house } from '@/domain/presets/house.ts'
import { techno } from '@/domain/presets/techno.ts'
import { drill } from '@/domain/presets/drill.ts'
import { jazz } from '@/domain/presets/jazz.ts'
import { blues } from '@/domain/presets/blues.ts'
import { neoSoul } from '@/domain/presets/neo-soul.ts'
import { afroHouse } from '@/domain/presets/afro-house.ts'
import { drumAndBass } from '@/domain/presets/drum-and-bass.ts'
import { ukGarage } from '@/domain/presets/uk-garage.ts'
import { dubstep } from '@/domain/presets/dubstep.ts'
import { moombahton } from '@/domain/presets/moombahton.ts'
import { soul } from '@/domain/presets/soul.ts'
import { tripHop } from '@/domain/presets/trip-hop.ts'
import { christmas } from '@/domain/presets/christmas.ts'
import { toCompression, toMaster, toTrackParameters } from '@/domain/sound-parameters.ts'
import type { TrackType } from '@/domain/track-types.ts'
import type { Step, Track } from '@/domain/track.interface.ts'

const SOFT_VELOCITY = 0.6

/** Turns step text like `x-o-` into steps. Throws if it isn't exactly 16 steps of `x`, `o` and `-`. */
export function parseSteps(text: string): Step[] {
  if (text.length !== STEP_COUNT) {
    throw new Error(`Step text must be ${STEP_COUNT} long, got ${text.length}: "${text}"`)
  }

  return Array.from(text, (character) => {
    if (character === 'x') return { active: true, velocity: 1 }
    if (character === 'o') return { active: true, velocity: SOFT_VELOCITY }
    if (character === '-') return { active: false, velocity: 1 }
    throw new Error(`Step text may only contain x, o and -, got "${character}" in "${text}"`)
  })
}

const EMPTY_STEPS = '-'.repeat(STEP_COUNT)

/** Where the preset's sample for a track type is served, or `''` if it has none. */
export function presetSampleUrl(preset: Preset, type: TrackType): string {
  const sample = preset.tracks[type]?.sample
  return sample ? `/samples/${preset.folder}/${sample}` : ''
}

/**
 * Returns the state with the preset applied. Track ids, types, choke groups and the selected
 * track stay; samples come from the preset. Whatever the preset doesn't set goes to its default, and mutes go off.
 */
export function applyPreset(state: PersistedState, preset: Preset): PersistedState {
  return {
    ...state,
    preset: preset.name,
    tempo: preset.tempo,
    compression: toCompression(preset.compression),
    master: toMaster(preset.master),
    tracks: state.tracks.map((track): Track => {
      const presetTrack = preset.tracks[track.type]

      return {
        ...track,
        ...toTrackParameters(presetTrack?.sound),
        sampleUrl: presetSampleUrl(preset, track.type),
        steps: parseSteps(presetTrack?.steps ?? EMPTY_STEPS),
        muted: false,
      }
    }),
  }
}

/** All presets, in the order the picker steps through them. The first one is the starting groove. */
export const PRESETS: Preset[] = [
  boomBap,
  house,
  techno,
  drill,
  jazz,
  blues,
  neoSoul,
  afroHouse,
  drumAndBass,
  ukGarage,
  dubstep,
  moombahton,
  soul,
  tripHop,
  christmas,
]
