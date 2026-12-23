import type { Preset } from '@/domain/preset.interface.ts'

/** A light swing: the loop plays straight, so the drums only loosen up a little. */
const HOUSE_SOUND = { swing: 55, swingDivision: 16 } as const

/**
 * Lo-fi house: dusty, jazzy and warm, around a loop of eight bars in G minor. The hats shuffle, the
 * dull clap drags a little, a smoky sax answers, and the compressor and the pump make it all
 * breathe with the kick.
 */
export const house: Preset = {
  name: 'House',
  folder: 'house',
  tempo: 115,
  master: { pump: 0.4 },
  compression: { threshold: -26, ratio: 4, release: 0.15, makeup: 6 },
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      // The thump takes 15 ms to get going, so it starts early to land on the beat
      sound: { ...HOUSE_SOUND, offset: -15, distortion: 0.2 },
      sample: 'HS_KCK_Thump.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: { ...HOUSE_SOUND, offset: 6, filter: 1_800, reverb: 0.15 },
      sample: 'HS_CLP_Bright.flac',
    },
    closedHat: {
      steps: 'x--ox--ox--ox--o',
      sound: { ...HOUSE_SOUND, volume: 0.5, filter: 9_000 },
      sample: 'HS_HAT_Hiss.flac',
    },
    openHat: {
      steps: '--x---x---x---x-',
      sound: { ...HOUSE_SOUND, volume: 0.35, filter: 9_000 },
      sample: 'HS_OHH_Lite.flac',
    },
    perc: {
      steps: '-----o----o--o--',
      sound: { ...HOUSE_SOUND, volume: 0.6, reverb: 0.15 },
      sample: 'HS_CNG_Brick.flac',
    },
    bass: {
      // The loop's own bass is on C until the last beat of every other bar
      steps: '---x--x--x------',
      sound: {
        ...HOUSE_SOUND,
        volume: 0.6,
        decay: 700,
        distortion: 0.15,
        bars: 2,
      },
      sample: 'HS_BAS_Warm_C.flac',
    },
    chord: {
      steps: '------x---------',
      // From C down to G, which is in every bar of the loop
      sound: {
        ...HOUSE_SOUND,
        volume: 0.5,
        pitch: -5,
        decay: 1_900,
        filter: 5_000,
        reverb: 0.5,
        delay: 0.3,
        delayDivision: '1/8',
        bars: 2,
      },
      sample: 'HS_SAX_Growl_C.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...HOUSE_SOUND, volume: 0.8, bars: 8 },
      sample: 'HS_LP_Falling_Gm.flac',
    },
  },
}
