import { STEP_COUNT } from '@/domain/steps.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import {
  toCompression,
  toTrackParameters,
  type Compression,
  type TrackParameters,
} from '@/domain/sound-parameters.ts'
import type { TrackType } from '@/domain/track-types.ts'
import type { Step, Track } from '@/domain/track.interface.ts'

const SOFT_VELOCITY = 0.6

/** What one track plays and how it sounds in a preset. Sound parameters left out stay at their defaults. */
export interface PresetTrack {
  /** One character per step: `x` a hit, `o` a soft hit, `-` a rest. */
  steps: string
  sound?: Partial<TrackParameters>
  /** File name in the preset's sample folder. Without one, the track is silent. */
  sample?: string
}

/** A complete starting groove. Tracks are matched by type, because track ids are random. */
export interface Preset {
  name: string
  /** The preset's folder in `public/samples/`. */
  folder: string
  tempo: number
  tracks: Partial<Record<TrackType, PresetTrack>>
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

const BOOM_BAP_SOUND = { swing: 58, swingDivision: 16 } as const

const boomBap: Preset = {
  name: 'Boom Bap',
  folder: 'boom-bap',
  tempo: 90,
  tracks: {
    kick: { steps: 'x------x--x-----', sound: BOOM_BAP_SOUND, sample: 'BB_KCK_Dusty_01.wav' },
    snare: { steps: '----x-------x---', sound: BOOM_BAP_SOUND, sample: 'BB_SNR_Crack_04.wav' },
    closedHat: { steps: 'x-o-x-o-x-o-x---', sound: BOOM_BAP_SOUND, sample: 'BB_HAT_Closed_02.wav' },
    openHat: { steps: '--------------x-', sound: BOOM_BAP_SOUND, sample: 'BB_HAT_Open_01.wav' },
    perc: { steps: '----------------', sound: BOOM_BAP_SOUND },
    bass: { steps: '----------------', sound: BOOM_BAP_SOUND, sample: 'BB_BASS_80_Gm.wav' },
    chord: { steps: '----------------', sound: BOOM_BAP_SOUND },
    fx: { steps: 'x---------------', sound: BOOM_BAP_SOUND, sample: 'BB_FX_JazzLoop_90.wav' },
  },
}

const HOUSE_SOUND = { swing: 54, swingDivision: 16 } as const

const house: Preset = {
  name: 'House',
  folder: 'house',
  tempo: 124,
  tracks: {
    kick: { steps: 'x---x---x---x---', sound: HOUSE_SOUND, sample: 'HS_KCK_Round_01.wav' },
    snare: { steps: '----x-------x---', sound: HOUSE_SOUND, sample: 'HS_CLP_Wide_02.wav' },
    closedHat: { steps: 'o---o---o---o-oo', sound: HOUSE_SOUND, sample: 'HS_HAT_Closed_03.wav' },
    openHat: { steps: '--x---x---x---x-', sound: HOUSE_SOUND, sample: 'HS_HAT_Open_02.wav' },
    perc: { steps: '---o------o--o--', sound: HOUSE_SOUND, sample: 'HS_PRC_Conga_01.wav' },
    bass: { steps: '--x---x---x-x-x-', sound: HOUSE_SOUND, sample: 'HS_BASS_Organ_124_Am.wav' },
    chord: { steps: '---x------x-----', sound: HOUSE_SOUND, sample: 'HS_CHD_Stab_Am.wav' },
    fx: { steps: 'x---------------', sound: HOUSE_SOUND, sample: 'HS_FX_Sweep_01.wav' },
  },
}

const techno: Preset = {
  name: 'Techno',
  folder: 'techno',
  tempo: 130,
  tracks: {
    kick: { steps: 'x---x---x---x---', sample: 'TC_KCK_Rumble_01.wav' },
    snare: { steps: '----o-------o---', sample: 'TC_CLP_Warehouse_02.wav' },
    closedHat: { steps: 'xoxoxoxoxoxoxoxo', sample: 'TC_HAT_Closed_04.wav' },
    openHat: { steps: '------x-------x-', sample: 'TC_HAT_Open_03.wav' },
    perc: { steps: '--o--o----o--o--', sample: 'TC_PRC_Rim_02.wav' },
    bass: { steps: '--xx--xx--xx--xx', sample: 'TC_BASS_Roll_130_Fm.wav' },
    chord: { steps: '---x-----x------', sample: 'TC_CHD_Dub_Fm.wav' },
    fx: { steps: 'x---------------', sample: 'TC_FX_Riser_01.wav' },
  },
}

/** Half-time: the snare lands on beat 3, while the hats run in sixteenths. */
const trap: Preset = {
  name: 'Trap',
  folder: 'trap',
  tempo: 140,
  tracks: {
    kick: { steps: 'x------x--x-----', sample: 'TR_KCK_Punch_01.wav' },
    snare: { steps: '--------x-------', sample: 'TR_SNR_Snap_03.wav' },
    closedHat: { steps: 'xoxoxoxoxoxxxx--', sample: 'TR_HAT_Closed_01.wav' },
    openHat: { steps: '--------------x-', sample: 'TR_HAT_Open_02.wav' },
    perc: { steps: '---o------o-----', sample: 'TR_PRC_Rim_01.wav' },
    bass: { steps: 'x------x--x-----', sample: 'TR_808_Long_F.wav' },
    chord: { steps: 'x-------x-------', sample: 'TR_CHD_Bell_Fm.wav' },
    fx: { steps: 'x---------------', sample: 'TR_FX_Tag_01.wav' },
  },
}

/** All presets, in the order the picker steps through them. The first one is the starting groove. */
export const PRESETS: Preset[] = [boomBap, house, techno, trap]
