import type { Preset } from '@/domain/preset.interface.ts'

/** A light sixteenth swing, so the hats skip instead of running straight. */
const DUBSTEP_SOUND = { swing: 56, swingDivision: 16 } as const

/**
 * Dubstep: half-time at 140, with one big snare on beat 3 and a lot of space around it. Two
 * basses carry the groove: one plays before the snare, and one on the chord track answers after
 * it. The answer is a long phrase, so its decay fades it out before the next bar. The groovebox has
 * no LFO, so the wobble has to be in the samples. Skippy hats and echoing glitches fill the gaps.
 * FX plays a bass loop of four bars.
 */
export const dubstep: Preset = {
  name: 'Dubstep',
  folder: 'dubstep',
  tempo: 140,
  tracks: {
    kick: {
      steps: 'x-----o---x-----',
      sound: DUBSTEP_SOUND,
      sample: 'DS_KCK_Drop.flac',
    },
    snare: {
      steps: '--------x-------',
      sound: { ...DUBSTEP_SOUND, reverb: 0.2 },
      sample: 'DS_SNR_Slab.flac',
    },
    closedHat: {
      steps: 'x--o--x---xo--x-',
      sound: { ...DUBSTEP_SOUND, volume: 0.4 },
      sample: 'DS_HAT_Chang.flac',
    },
    openHat: {
      steps: '------------x---',
      sound: { ...DUBSTEP_SOUND, volume: 0.35 },
      sample: 'DS_OHH_Static.flac',
    },
    perc: {
      steps: '---o---------o-o',
      sound: {
        ...DUBSTEP_SOUND,
        volume: 0.6,
        delay: 0.25,
        delayDivision: '1/8',
      },
      sample: 'DS_FX_Blip.flac',
    },
    bass: {
      steps: 'x-----x---------',
      sound: DUBSTEP_SOUND,
      sample: 'DS_BAS_Dirty_D.flac',
    },
    chord: {
      steps: '----------x-----',
      sound: { ...DUBSTEP_SOUND, volume: 0.6, decay: 1_900 },
      sample: 'DS_BAS_Swamp_Dm.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...DUBSTEP_SOUND, volume: 0.5, bars: 4 },
      sample: 'DS_LP_Chompd_Dm.flac',
    },
  },
}
