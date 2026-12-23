import type { Preset } from '@/domain/preset.interface.ts'

/** The shuffle measured in the loop: its in-between sixteenths come a quarter step late. */
const UK_GARAGE_SOUND = { swing: 62, swingDivision: 16 } as const

/**
 * UK garage: a two-step around a dark loop of eight bars, which moves between F sharp and G and has
 * its own bass. The kick skips beats 2, 3 and 4, the snare holds 2 and 4, and the hats shuffle.
 */
export const ukGarage: Preset = {
  name: 'UK Garage',
  folder: 'uk-garage',
  tempo: 135,
  tracks: {
    kick: {
      steps: 'x---------x-----',
      sound: UK_GARAGE_SOUND,
      sample: 'UG_KCK_Move.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: UK_GARAGE_SOUND,
      sample: 'UG_SNR_Heat.flac',
    },
    closedHat: {
      steps: '--x-------x---xo',
      sound: { ...UK_GARAGE_SOUND, volume: 0.5 },
      sample: 'UG_HAT_Hottap.flac',
    },
    openHat: {
      steps: '------x---------',
      sound: { ...UK_GARAGE_SOUND, volume: 0.5 },
      sample: 'UG_OHH_High.flac',
    },
    perc: {
      steps: '-------------o--',
      sound: { ...UK_GARAGE_SOUND, volume: 0.5 },
      sample: 'UG_PRC_Dull.flac',
    },
    bass: {
      steps: 'x--x--x---x-----',
      // From F up to the loop's F sharp, and only in every other bar: the loop is in G in between
      sound: { ...UK_GARAGE_SOUND, volume: 0.6, pitch: 1, bars: 2 },
      sample: 'UG_BAS_Donk_F.flac',
    },
    chord: {
      steps: '------x---------',
      sound: { ...UK_GARAGE_SOUND, volume: 0.3, reverb: 0.8, delay: 0.85, bars: 4 },
      sample: 'UG_VOX_Yeah_Fs.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...UK_GARAGE_SOUND, volume: 0.7, bars: 8 },
      sample: 'UG_LP_Phryg_Fs.flac',
    },
  },
}
