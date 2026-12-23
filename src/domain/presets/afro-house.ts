import type { Preset } from '@/domain/preset.interface.ts'

/** A light sixteenth swing, just enough to loosen the percussion. */
const AFRO_HOUSE_SOUND = { swing: 54, swingDivision: 16 } as const

/**
 * Afro house: four on the floor under rolling, syncopated congas, which carry the groove. Open
 * hats on the off-beats, a closed hat that tightens them, a bass that stays off the kick, and a
 * wide pad with a chant or vocal on FX echoing in quarters.
 */
export const afroHouse: Preset = {
  name: 'Afro House',
  folder: 'afro-house',
  tempo: 122,
  master: { pump: 0.25 },
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sound: AFRO_HOUSE_SOUND,
      sample: 'AH_KCK_Calm.flac',
    },
    snare: {
      steps: '----o-------o---',
      sound: { ...AFRO_HOUSE_SOUND, reverb: 0.15 },
      sample: 'AH_CLP_Kwi.flac',
    },
    closedHat: {
      steps: 'o--oo--oo--oo--o',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.3 },
      sample: 'AH_SHK_Kiwi.flac',
    },
    openHat: {
      steps: '--x---x---x---x-',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.3 },
      sample: 'AH_OHH_Dede.flac',
    },
    perc: {
      steps: '--x--x-o--x--o-o',
      sound: { ...AFRO_HOUSE_SOUND, reverb: 0.1 },
      sample: 'AH_CNG_Hard.flac',
    },
    bass: {
      steps: 'x-o---x-o-------',
      sound: { ...AFRO_HOUSE_SOUND, filter: 1_200, pitch: -1, distortion: 0.4 },
      sample: 'AH_BAS_Step_Gb.flac',
    },
    chord: {
      steps: '----------------',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.7, pitch: -1 },
      sample: 'AH_KEY_Native_Bm.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: {
        ...AFRO_HOUSE_SOUND,
        delay: 0.25,
        delayDivision: '1/4',
        volume: 0.7,
        bars: 8,
      },
      sample: 'AH_LP_Siniqla_Fm.flac',
    },
  },
}
