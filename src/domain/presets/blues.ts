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
      sample: 'BL_KCK_Gate.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: TRIPLET_SWING,
      sample: 'BL_SNR_Delta.flac',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-o-',
      sound: TRIPLET_SWING,
      sample: 'BL_HAT_Roomy.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: TRIPLET_SWING,
      sample: 'BL_OHH_Mainline.flac',
    },
    perc: {
      steps: '----------------',
      sound: TRIPLET_SWING,
      sample: 'BL_SHK_Rattle.flac',
    },
    bass: {
      steps: 'x-----o-x-------',
      sound: TRIPLET_SWING,
      sample: 'BL_BAS_Low_E.flac',
    },
    chord: {
      steps: '----o-------o---',
      sound: TRIPLET_SWING,
      sample: 'BL_KEY_Desert_E.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: TRIPLET_SWING,
      sample: 'BL_GTR_Wah_E.flac',
    },
  },
}
