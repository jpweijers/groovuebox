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
    kick: { steps: 'x---x---x---x---', sample: 'MB_KCK_08.flac' },
    snare: { steps: '---x--x----x--x-', sample: 'MB_SNR_OG.flac' },
    closedHat: {
      steps: '--x---x---x-----',
      // The shake takes 45 ms to get going, so it starts early to land on the step
      sound: { volume: 0.4, offset: -45 },
      sample: 'MB_SHK_Wood.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { volume: 0.4 },
      sample: 'MB_BEL_Ankle.flac',
    },
    perc: {
      steps: '--o--o----o--o-o',
      sound: { reverb: 0.1 },
      sample: 'MB_DHL_03.flac',
    },
    bass: {
      steps: 'x--x--x---------',
      sound: { volume: 0.8, decay: 1_200 },
      sample: 'MB_808_Sub_C.flac',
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
      sample: 'MB_SAN_Lofi_Cs.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { volume: 0.7, bars: 4 },
      sample: 'MB_LP_Rage_Cm.flac',
    },
  },
}
