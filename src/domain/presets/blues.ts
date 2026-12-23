import type { Preset } from '@/domain/preset.interface.ts'

/** Swung eighths at about two thirds give the triplet feel of a blues shuffle. */
const TRIPLET_SWING = { swing: 66, swingDivision: 8 } as const

/** A shuffle: kick on 1 and 3, backbeat on 2 and 4, swung eighths on the hats, and a bass that leaves room. */
export const blues: Preset = {
  name: 'Blues',
  folder: 'blues',
  tempo: 96,
  tracks: {
    kick: {
      steps: 'x-------x-------',
      sound: TRIPLET_SWING,
      sample: 'CO_TC_kick_gate.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: TRIPLET_SWING,
      sample: 'PMSP_Snare_Blues.flac',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-o-',
      sound: TRIPLET_SWING,
      sample: 'CO_TC_hat_bright_roomy.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: TRIPLET_SWING,
      sample: 'RT_Jesus_on_the_Mainline_HH_Open.flac',
    },
    perc: {
      steps: '----------------',
      sound: TRIPLET_SWING,
      sample: 'CO_PSY_shaker_weekend_rattle.flac',
    },
    bass: {
      steps: 'x-----o-x-------',
      sound: TRIPLET_SWING,
      sample: 'CO_TC_bass_electric_E1.flac',
    },
    chord: {
      steps: '----o-------o---',
      sound: TRIPLET_SWING,
      sample: 'CO_PSY_CP70_desert_echoes_chord_Emaj.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: TRIPLET_SWING,
      sample: 'SLS_SS_guitar_electric_wah_lead_solo_blues_riff_Emaj.flac',
    },
  },
}
