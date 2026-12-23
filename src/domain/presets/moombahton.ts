import type { Preset } from '@/domain/preset.interface.ts'

/**
 * Moombahton around a Carnatic violin, straight because the violin ducks on every beat, where the
 * kick lands. The snare plays the dembow rhythm, a dholak fills in, and a santoor answers the
 * violin, which is a melody of four bars.
 */
export const moombahton: Preset = {
  name: 'Moombahton',
  folder: 'indian',
  tempo: 100,
  tracks: {
    kick: { steps: 'x---x---x---x---', sample: 'BR_kick_08.flac' },
    snare: { steps: '---x--x----x--x-', sample: 'trap_snr_ogsnare.flac' },
    closedHat: {
      steps: '--x---x---x-----',
      // The shake takes 45 ms to get going, so it starts early to land on the step
      sound: { volume: 0.4, offset: -45 },
      sample: 'DHGOEL_wooden_shaker_one_shot_01.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { volume: 0.4 },
      sample: 'DHGOEL_ankle_bells_ghungroo_one_shot_metal_02.flac',
    },
    perc: {
      steps: '--o--o----o--o-o',
      sound: { reverb: 0.1 },
      sample: 'DHGOEL_dholak_one_shot_03.flac',
    },
    bass: {
      steps: 'x--x--x---------',
      sound: { volume: 0.8, decay: 1_200 },
      sample: 'KRS_808_sub_C.flac',
    },
    chord: {
      steps: '-------x----x---',
      // From C sharp down to the violin's C
      sound: {
        volume: 0.5,
        pitch: -1,
        decay: 900,
        reverb: 0.15,
        delay: 0.2,
        delayDivision: '1/8',
      },
      sample: 'AR_SNTR_santoor_lofi_tuning_Cs.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { volume: 0.7, bars: 4 },
      sample: 'AR_CV_100_violin_rage_processed_sidechain_Cmin.flac',
    },
  },
}
