import type { Preset } from '@/domain/preset.interface.ts'

/** Barely swung: the loop plays straight, so the drums only loosen up a little. */
const SOUL_SOUND = { swing: 54, swingDivision: 16 } as const

/**
 * Soulful hip-hop around a loop of eight bars. The drums stay simple and dusty to leave it room:
 * a kick that skips around the beat, a snare that drags a little, and soft hats. A flamenco guitar
 * leads into the loop's quieter second bar. The loop has a bass of its own, which starts
 * every other bar on a C: the sub only doubles that note.
 */
export const soul: Preset = {
  name: 'Soul',
  folder: 'soulful',
  tempo: 85,
  tracks: {
    kick: {
      steps: 'x--o--o---x----o',
      sound: { ...SOUL_SOUND, volume: 0.9 },
      sample: 'SL_KCK_Buff.flac',
    },
    snare: {
      steps: '----x-------x---',
      // The sample itself starts 15 ms late, so it still lands 10 ms behind the beat
      sound: { ...SOUL_SOUND, offset: -5, volume: 0.75 },
      sample: 'SL_RIM_Deadbolt.flac',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-oo',
      sound: { ...SOUL_SOUND, volume: 0.4, filter: 9_000 },
      sample: 'SL_HAT_Small.flac',
    },
    openHat: {
      steps: '-------x--------',
      sound: { ...SOUL_SOUND, volume: 0.3, filter: 9_000 },
      sample: 'SL_OHH_Pearl.flac',
    },
    perc: {
      steps: '----------------',
      sound: { ...SOUL_SOUND, volume: 0.9, reverb: 0.1, offset: -50 },
      sample: 'SL_SHK_MPC.flac',
    },
    bass: {
      steps: 'x---------------',
      sound: { ...SOUL_SOUND, volume: 0.5, decay: 1_200, bars: 2 },
      sample: 'SL_808_Subby_C.flac',
    },
    chord: {
      steps: '------------x---',
      sound: { ...SOUL_SOUND, volume: 0.6, reverb: 0.2, bars: 4 },
      sample: 'SL_GTR_Flame_Fm.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...SOUL_SOUND, volume: 0.8, bars: 8 },
      sample: 'SL_LP_Sou_Cm.flac',
    },
  },
}
