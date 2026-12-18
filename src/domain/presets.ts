import { STEP_COUNT } from '@/domain/steps.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import {
  toCompression,
  toTrackParameters,
  type Compression,
  type TrackParameters,
} from '@/domain/sound-parameters.ts'
import type { Step, Track } from '@/domain/track.interface.ts'

const SOFT_VELOCITY = 0.6

/** What one track plays and how it sounds in a preset. Sound parameters left out stay at their defaults. */
export interface PresetTrack {
  /** One character per step: `x` a hit, `o` a soft hit, `-` a rest. */
  steps: string
  sound?: Partial<TrackParameters>
}

/** A complete starting groove. Tracks are matched by name, because track ids are random. */
export interface Preset {
  name: string
  tempo: number
  tracks: Record<string, PresetTrack>
  compression?: Partial<Compression>
}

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

/**
 * Returns the state with the preset applied. Track ids, names, samples, choke groups and the
 * selected track stay. Whatever the preset doesn't set goes to its default, and mutes go off.
 */
export function applyPreset(state: PersistedState, preset: Preset): PersistedState {
  return {
    ...state,
    tempo: preset.tempo,
    compression: toCompression(preset.compression),
    tracks: state.tracks.map((track): Track => {
      const presetTrack = preset.tracks[track.name]

      return {
        ...track,
        ...toTrackParameters(presetTrack?.sound),
        steps: parseSteps(presetTrack?.steps ?? EMPTY_STEPS),
        muted: false,
      }
    }),
  }
}

const BOOM_BAP_SOUND = { swing: 58, swingDivision: 16 } as const

const boomBap: Preset = {
  name: 'Boom Bap',
  tempo: 90,
  tracks: {
    Kick: { steps: 'x------x--x-----', sound: BOOM_BAP_SOUND },
    Snare: { steps: '----x-------x---', sound: BOOM_BAP_SOUND },
    'Close Hat': { steps: 'x-o-x-o-x-o-x---', sound: BOOM_BAP_SOUND },
    'Open Hat': { steps: '--------------x-', sound: BOOM_BAP_SOUND },
    Jazz: { steps: 'x---------------', sound: BOOM_BAP_SOUND },
    Bass: { steps: '----------------', sound: BOOM_BAP_SOUND },
    'Track 7': { steps: '----------------', sound: BOOM_BAP_SOUND },
    'Track 8': { steps: '----------------', sound: BOOM_BAP_SOUND },
  },
}

/** All presets. The first one is the starting groove that Reset goes back to. */
export const PRESETS: Preset[] = [boomBap]
