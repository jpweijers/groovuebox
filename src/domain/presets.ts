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
    kick: {
      steps: 'x------x--x-----',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_KCK_Dusty_01.wav',
    },
    snare: {
      steps: '----x-------x---',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_SNR_Crack_04.wav',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x---',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_HAT_Closed_02.wav',
    },
    openHat: {
      steps: '--------------x-',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_HAT_Open_01.wav',
    },
    perc: { steps: '----------------', sound: BOOM_BAP_SOUND },
    bass: {
      steps: '----------------',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_BASS_80_Gm.wav',
    },
    chord: { steps: '----------------', sound: BOOM_BAP_SOUND },
    fx: {
      steps: 'x---------------',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_FX_JazzLoop_90.wav',
    },
  },
}

const HOUSE_SOUND = { swing: 54, swingDivision: 16 } as const

const house: Preset = {
  name: 'House',
  folder: 'house',
  tempo: 124,
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sound: HOUSE_SOUND,
      sample: 'HS_KCK_Round_01.wav',
    },
    snare: {
      steps: '----x-------x---',
      sound: HOUSE_SOUND,
      sample: 'HS_CLP_Wide_02.wav',
    },
    closedHat: {
      steps: 'o---o---o---o-oo',
      sound: HOUSE_SOUND,
      sample: 'HS_HAT_Closed_03.wav',
    },
    openHat: {
      steps: '--x---x---x---x-',
      sound: HOUSE_SOUND,
      sample: 'HS_HAT_Open_02.wav',
    },
    perc: {
      steps: '---o------o--o--',
      sound: HOUSE_SOUND,
      sample: 'HS_PRC_Conga_01.wav',
    },
    bass: {
      steps: '--x---x---x-x-x-',
      sound: HOUSE_SOUND,
      sample: 'HS_BASS_Organ_124_Am.wav',
    },
    chord: {
      steps: '---x------x-----',
      sound: HOUSE_SOUND,
      sample: 'HS_CHD_Stab_Am.wav',
    },
    fx: {
      steps: 'x---------------',
      sound: HOUSE_SOUND,
      sample: 'HS_FX_Sweep_01.wav',
    },
  },
}

const techno: Preset = {
  name: 'Techno',
  folder: 'techno',
  tempo: 130,
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sample: 'BOS_HDT_Kick_One_Shot_Rumble.wav',
    },
    snare: { steps: '----o-------o---', sample: 'dtdk_drum_kit3_clap.wav' },
    closedHat: {
      steps: 'xoxoxoxoxoxoxoxo',
      sound: { volume: 0.3 },
      sample: 'BOS_HDT_Hat_Closed_One_Shot_Feelings.wav',
    },
    openHat: {
      steps: '------x-------x-',
      sound: { volume: 0.4 },
      sample: 'BOS_HDT_Hat_Open_One_Shot_Taste.wav',
    },
    perc: {
      steps: '--o--o----o--o--',
      sample: 'dt2_snare_one_shot_mid_short_rimmie.wav',
    },
    bass: {
      steps: '--x---xx------xx',
      sound: { pitch: -2, distortion: 0.2 },
      sample: 'tp_md_bass_halfstep_G.wav',
    },
    chord: { steps: '----------------', sample: 'ddt_synth_fan_Fm.wav' },
    fx: {
      steps: 'x---------------',
      sample: 'BOS_HDT_130_Synth_Pad_Loop_Ground_Fm.wav',
    },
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

/** Swung eighths at about two thirds give the triplet feel of a blues shuffle. */
const TRIPLET_SWING = { swing: 66, swingDivision: 8 } as const

/** Lightly swung sixteenths: laid back, behind the beat, not a full shuffle. */
const LONDON_JAZZ_SOUND = { swing: 58, swingDivision: 16 } as const

/**
 * Modern London jazz: a relaxed, broken-beat groove. Backbeat on 2 and 4 with ghost notes around
 * it, a kick that skips around the beat, hats that breathe instead of running straight, and one
 * open hat to lift the end of the bar. The snare drags 15 ms behind and is cut short, so the ghost
 * notes stay small; hats and keys are darkened and sit in a little room.
 */
const jazz: Preset = {
  name: 'Jazz',
  folder: 'jazz',
  tempo: 83,
  tracks: {
    kick: {
      steps: 'x-----x---x--o--',
      sound: LONDON_JAZZ_SOUND,
      sample: 'KMRBI_SJ_kick_one_shot_ghost_note.wav',
    },
    snare: {
      steps: '----x--o-o--x---',
      sound: { ...LONDON_JAZZ_SOUND, offset: 15, decay: 400 },
      sample: 'KMRBI_SJ_snare_one_shot_gold.wav',
    },
    closedHat: {
      steps: 'x-oxx-o-x-oxx---',
      sound: { ...LONDON_JAZZ_SOUND, filter: 9_000, reverb: 0.1 },
      sample: 'KMRBI_SJ_hihat_one_shot_alchemy.wav',
    },
    openHat: {
      steps: '--------------x-',
      sound: { ...LONDON_JAZZ_SOUND, filter: 8_000, reverb: 0.15 },
      sample: 'KMRBI_SJ_open_hihat_one_shot_hiss.wav',
    },
    perc: {
      steps: '----o-------o---',
      sound: { ...LONDON_JAZZ_SOUND, reverb: 0.1 },
      sample: 'KMRBI_SJ_percussion_shaker_one_shot_doble.wav',
    },
    bass: {
      steps: 'x------x--x-----',
      sound: LONDON_JAZZ_SOUND,
      sample: 'KMRBI_SJ_electric_bass_one_shot_deep_F.wav',
    },
    chord: {
      steps: '--o-------------',
      sound: { ...LONDON_JAZZ_SOUND, filter: 4_000, reverb: 0.25 },
      sample: 'dejatru_one_shot_electric_guitar_Fmin9.wav',
    },
    fx: {
      steps: 'x---------------',
      sound: LONDON_JAZZ_SOUND,
      sample: 'KMRBI_SJ_83_loop_submersed_intro_Fm.wav',
    },
  },
}

/** A shuffle: kick on 1 and 3, backbeat on 2 and 4, swung eighths on the hats, and a bass that leaves room. */
const blues: Preset = {
  name: 'Blues',
  folder: 'blues',
  tempo: 96,
  tracks: {
    kick: {
      steps: 'x-------x-------',
      sound: TRIPLET_SWING,
      sample: 'CO_TC_kick_gate.wav',
    },
    snare: {
      steps: '----x-------x---',
      sound: TRIPLET_SWING,
      sample: 'PMSP_Snare_Blues.wav',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-o-',
      sound: TRIPLET_SWING,
      sample: 'CO_TC_hat_bright_roomy.wav',
    },
    openHat: {
      steps: '--------------x-',
      sound: TRIPLET_SWING,
      sample: 'RT_Jesus_on_the_Mainline_HH_Open.wav',
    },
    perc: {
      steps: '----------------',
      sound: TRIPLET_SWING,
      sample: 'CO_PSY_shaker_weekend_rattle.wav',
    },
    bass: {
      steps: 'x-----o-x-------',
      sound: TRIPLET_SWING,
      sample: 'CO_TC_bass_electric_E1.wav',
    },
    chord: {
      steps: '----o-------o---',
      sound: TRIPLET_SWING,
      sample: 'CO_PSY_CP70_desert_echoes_chord_Emaj.wav',
    },
    fx: {
      steps: 'x---------------',
      sound: TRIPLET_SWING,
      sample: 'SLS_SS_guitar_electric_wah_lead_solo_blues_riff_Emaj.wav',
    },
  },
}

/** Loose sixteenths, a bit more swing than jazz. */
const NEO_SOUL_SOUND = { swing: 60, swingDivision: 16 } as const

/**
 * Neo soul in the D'Angelo style: the drunk feel. The kick stays on the grid while the snare, hats
 * and bass each drag behind it by a different amount, so the groove leans back without falling
 * apart. Warm, darkened keys sit underneath in a little room.
 */
const neoSoul: Preset = {
  name: 'Neo Soul',
  folder: 'neo-soul',
  tempo: 80,
  tracks: {
    kick: {
      steps: 'x-----x-x-----o-',
      sound: NEO_SOUL_SOUND,
      sample: 'OS_UMS_kick_direct.wav',
    },
    snare: {
      steps: '--o-x-----o-x---',
      sound: { ...NEO_SOUL_SOUND, offset: 25 },
      sample: 'OS_UMS_rim_paradise.wav',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-oo',
      sound: { ...NEO_SOUL_SOUND, offset: 10, filter: 7_000 },
      sample: 'OS_UMS_hihat_diss.wav',
    },
    openHat: {
      steps: '-------x--------',
      sound: { ...NEO_SOUL_SOUND, offset: 10, filter: 7_000 },
      sample: 'NS_HAT_Open_01.wav',
    },
    perc: {
      steps: '------o-------o-',
      sound: { ...NEO_SOUL_SOUND, reverb: 0.1 },
      sample: 'OS_UMS_snap_short.wav',
    },
    bass: {
      steps: 'x------x--o-----',
      sound: { ...NEO_SOUL_SOUND, offset: 20, filter: 1_500 },
      sample: 'JJP_R90SRNB_synth_bass_one_shot_sub_Gm.wav',
    },
    chord: {
      steps: '----------o-----',
      sound: { ...NEO_SOUL_SOUND, filter: 3_500, reverb: 0.3 },
      sample: 'PJ_NJII_Keys_Mellow_electric_piano_Gmin7.wav',
    },
    fx: {
      steps: 'x---------------',
      sound: NEO_SOUL_SOUND,
      sample: 'OS_GHI_80_wherewegoin_Gm.wav',
    },
  },
}

/**
 * Dancehall: straight, not swung. Kick and bass play the 3+3+2 riddim, the snare holds the
 * backbeat, and a rim answers in between. The FX hit (an air horn, say) echoes in eighths.
 */
const dancehall: Preset = {
  name: 'Dancehall',
  folder: 'dancehall',
  tempo: 96,
  tracks: {
    kick: { steps: 'x--x--x-x--x--x-', sample: 'SO_AS2_kick_matam.wav' },
    snare: {
      steps: '----x-------x---',
      sound: { reverb: 0.1 },
      sample: 'SO_AS2_snare_dakar.wav',
    },
    closedHat: {
      steps: 'o-x-o-x-o-x-o-x-',
      sound: { volume: 0.4 },
      sample: 'SO_SH_hihat_walo.wav',
    },
    openHat: { steps: '---------------x', sample: 'BOI1DA_open_hihat_04.wav' },
    perc: { steps: '--o----o--o----o', sample: 'OS_AS_Gift_Tamb.wav' },
    bass: {
      steps: 'x--o--o---------',
      sound: { decay: 400, filter: 1_000 },
      sample: 'SO_PI_808_smoked_Bb.wav',
    },
    chord: {
      steps: '----------------',
      sound: {
        volume: 0.6,
        delay: 0.35,
        delayFeedback: 0.4,
        delayDivision: '1/8',
      },
      sample: 'SO_LD_guitar_stab_Ebm.wav',
    },
    fx: {
      steps: '----------------',
      sound: { delay: 0.3, delayDivision: '1/8' },
      sample: 'SO_AS2_96_sad_kolda_Bbmin.wav',
    },
  },
}

/** A light sixteenth swing, just enough to loosen the percussion. */
const AFRO_HOUSE_SOUND = { swing: 54, swingDivision: 16 } as const

/**
 * Afro house: four on the floor under rolling, syncopated congas, which carry the groove. Open
 * hats on the off-beats, a closed hat that tightens them, a bass that stays off the kick, and a
 * wide pad with a chant or vocal on FX echoing in quarters.
 */
const afroHouse: Preset = {
  name: 'Afro House',
  folder: 'afro-house',
  tempo: 122,
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sound: AFRO_HOUSE_SOUND,
      sample: 'FSS_S2MHEV6_Kick_Equanimity.wav',
    },
    snare: {
      steps: '----o-------o---',
      sound: { ...AFRO_HOUSE_SOUND, reverb: 0.15 },
      sample: 'SS_GAT_clap_kwi.wav',
    },
    closedHat: {
      steps: 'o--oo--oo--oo--o',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.3 },
      sample: 'SS_GAT_shaker_kiwii.wav',
    },
    openHat: {
      steps: '--x---x---x---x-',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.3 },
      sample: 'SS_GAT_hihat_open_dede.wav',
    },
    perc: {
      steps: '--x--x-o--x--o-o',
      sound: { ...AFRO_HOUSE_SOUND, reverb: 0.1 },
      sample: 'SS_SAP_perc_conga_mid_high_hard.wav',
    },
    bass: {
      steps: 'x-o---x-o-------',
      sound: { ...AFRO_HOUSE_SOUND, filter: 1_200, pitch: -1, distortion: 0.4 },
      sample: 'SPS_KB_bass_synth_note_step_stopper_Gb.wav',
    },
    chord: {
      steps: '----------------',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.7, pitch: -1 },
      sample: 'DI_nativetongue_keys_Bmin.wav',
    },
    fx: {
      steps: 'x---------------',
      sound: {
        ...AFRO_HOUSE_SOUND,
        delay: 0.25,
        delayDivision: '1/4',
        volume: 0.7,
      },
      sample: 'FO4_AHV1_122_synth_lead_siniqla_Fmin.wav',
    },
  },
}

/**
 * Drum & bass: the two-step. Kick on 1 and on the "and" of 3, snare on 2 and 4, with ghost
 * snares pushing into the next hit. Straight, fast eighths on the hats. The bass follows the kick
 * and holds, so give it a long reese or sub note; the pad and atmosphere fill the space above.
 */
const drumAndBass: Preset = {
  name: 'Drum & Bass',
  folder: 'drum-and-bass',
  tempo: 174,
  tracks: {
    kick: { steps: 'x---------x-----', sample: 'TSP_AMOSS_kick_pong.wav' },
    snare: { steps: '----x-o-----x--o', sample: 'TSP_AMOSS_snare_dust.wav' },
    closedHat: {
      steps: 'x-o-x-o-x-o-x---',
      sound: { volume: 0.5 },
      sample: 'TSP_AMOSS_hat_closed_creep.wav',
    },
    openHat: {
      steps: '--------------x-',
      sound: { volume: 0.5 },
      sample: 'TSP_AMOSS_hat_open_snapper.wav',
    },
    perc: {
      steps: '------o---o-----',
      sound: { volume: 0.4 },
      sample: 'TSP_AMOSS_ride_pry.wav',
    },
    bass: {
      steps: 'x---------x-----',
      sound: { filter: 3_000, distortion: 0.1 },
      sample: 'TSP_AMOSS_808_spine_F.wav',
    },
    chord: {
      steps: 'x---------------',
      sound: { volume: 0.6, reverb: 0.35 },
      sample: 'TSP_AMOSS_bass_synth_whomp_D.wav',
    },
    fx: {
      steps: '----------------',
      sound: { pitch: -1, delay: 0.25, delayDivision: '1/4' },
      sample: 'JNG_174_FX_Ambience_Liquid.wav',
    },
  },
}

/** All presets, in the order the picker steps through them. The first one is the starting groove. */
export const PRESETS: Preset[] = [
  boomBap,
  house,
  techno,
  trap,
  jazz,
  blues,
  neoSoul,
  dancehall,
  afroHouse,
  drumAndBass,
]
