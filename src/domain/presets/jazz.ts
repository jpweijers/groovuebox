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
      sample: 'KMRBI_SJ_kick_one_shot_ghost_note.flac',
    },
    snare: {
      steps: '----x--o-o--x---',
      sound: { ...LONDON_JAZZ_SOUND, offset: 15, decay: 400 },
      sample: 'KMRBI_SJ_snare_one_shot_gold.flac',
    },
    closedHat: {
      steps: 'x-oxx-o-x-oxx---',
      sound: { ...LONDON_JAZZ_SOUND, filter: 9_000, reverb: 0.1 },
      sample: 'KMRBI_SJ_hihat_one_shot_alchemy.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { ...LONDON_JAZZ_SOUND, filter: 8_000, reverb: 0.15 },
      sample: 'KMRBI_SJ_open_hihat_one_shot_hiss.flac',
    },
    perc: {
      steps: '----o-------o---',
      sound: { ...LONDON_JAZZ_SOUND, reverb: 0.1 },
      sample: 'KMRBI_SJ_percussion_shaker_one_shot_doble.flac',
    },
    bass: {
      steps: 'x------x--x-----',
      sound: LONDON_JAZZ_SOUND,
      sample: 'KMRBI_SJ_electric_bass_one_shot_deep_F.flac',
    },
    chord: {
      steps: '--o-------------',
      sound: { ...LONDON_JAZZ_SOUND, filter: 4_000, reverb: 0.25 },
      sample: 'dejatru_one_shot_electric_guitar_Fmin9.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: LONDON_JAZZ_SOUND,
      sample: 'KMRBI_SJ_83_loop_submersed_intro_Fm.flac',
    },
  },
}
