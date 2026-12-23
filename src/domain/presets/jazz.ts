import type { Preset } from '@/domain/preset.interface.ts'

/** Lightly swung sixteenths: laid back, behind the beat, not a full shuffle. */
const LONDON_JAZZ_SOUND = { swing: 58, swingDivision: 16 } as const

/**
 * Modern London jazz: a relaxed, broken-beat groove. Backbeat on 2 and 4 with ghost notes around
 * it, a kick that skips around the beat, hats that breathe instead of running straight, and one
 * open hat to lift the end of the bar. The snare drags 15 ms behind and is cut short, so the ghost
 * notes stay small; hats and keys are darkened and sit in a little room.
 */
export const jazz: Preset = {
  name: 'Jazz',
  folder: 'jazz',
  tempo: 83,
  tracks: {
    kick: {
      steps: 'x-----x---x--o--',
      sound: LONDON_JAZZ_SOUND,
      sample: 'JZ_KCK_Ghost.flac',
    },
    snare: {
      steps: '----x--o-o--x---',
      sound: { ...LONDON_JAZZ_SOUND, offset: 15, decay: 400 },
      sample: 'JZ_SNR_Gold.flac',
    },
    closedHat: {
      steps: 'x-oxx-o-x-oxx---',
      sound: { ...LONDON_JAZZ_SOUND, volume: 0.4, filter: 9_000, reverb: 0.1 },
      sample: 'JZ_HAT_Alchemy.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { ...LONDON_JAZZ_SOUND, volume: 0.4, filter: 8_000, reverb: 0.15 },
      sample: 'JZ_OHH_Hiss.flac',
    },
    perc: {
      steps: '----o-------o---',
      sound: { ...LONDON_JAZZ_SOUND, reverb: 0.1, volume: 0.5 },
      sample: 'JZ_SHK_Doble.flac',
    },
    bass: {
      steps: 'x------o--------',
      sound: {
        ...LONDON_JAZZ_SOUND,
        distortion: 0.05,
        filter: 255,
        volume: 0.6,
      },
      sample: 'JZ_BAS_Long_C.flac',
    },
    chord: {
      // Once in four bars, when the loop is in F minor
      steps: '--o-------------',
      sound: { ...LONDON_JAZZ_SOUND, volume: 0.8, filter: 4_000, reverb: 0.25, bars: 4 },
      sample: 'JZ_GTR_Deja_Fm9.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...LONDON_JAZZ_SOUND, bars: 8 },
      sample: 'JZ_LP_Submerge_Fm.flac',
    },
  },
}
