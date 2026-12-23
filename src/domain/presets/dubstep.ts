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
      sample: 'TSP_ENEIV3_kick_drop.flac',
    },
    snare: {
      steps: '--------x-------',
      sound: { ...DUBSTEP_SOUND, reverb: 0.2 },
      sample: 'OS_FTK_Snare_08.flac',
    },
    closedHat: {
      steps: 'x--o--x---xo--x-',
      sound: { ...DUBSTEP_SOUND, volume: 0.4 },
      sample: 'TSP_ENEIV3_hat_closed_chang.flac',
    },
    openHat: {
      steps: '------------x---',
      sound: { ...DUBSTEP_SOUND, volume: 0.35 },
      sample: 'tp_ju_hat_one_shot_mid_white_noise.flac',
    },
    perc: {
      steps: '---o---------o-o',
      sound: {
        ...DUBSTEP_SOUND,
        volume: 0.6,
        delay: 0.25,
        delayDivision: '1/8',
      },
      sample: 'Lev_FX_Short_079.flac',
    },
    bass: {
      steps: 'x-----x---------',
      sound: DUBSTEP_SOUND,
      sample: '91V_UKB2_bass_synth_push_it_dirty_wob_D.flac',
    },
    chord: {
      steps: '----------x-----',
      sound: { ...DUBSTEP_SOUND, volume: 0.6, decay: 1_900 },
      sample: 'MO_RO_140_bass_wook_swamp_Dmin.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...DUBSTEP_SOUND, volume: 0.5, bars: 4 },
      sample: 'UTD_140_bass_loop_chompd_Dmin.flac',
    },
  },
}
