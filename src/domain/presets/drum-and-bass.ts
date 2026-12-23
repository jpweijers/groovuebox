import type { Preset } from '@/domain/preset.interface.ts'

/**
 * Drum & bass: the two-step. Kick on 1 and on the "and" of 3, snare on 2 and 4, with ghost
 * snares pushing into the next hit. Straight, fast eighths on the hats. The bass follows the kick
 * and holds, so give it a long reese or sub note; the pad and atmosphere fill the space above.
 */
export const drumAndBass: Preset = {
  name: 'Drum & Bass',
  folder: 'drum-and-bass',
  tempo: 174,
  tracks: {
    kick: { steps: 'x---------x-----', sample: 'DB_KCK_Pong.flac' },
    snare: { steps: '----x-o-----x--o', sample: 'DB_SNR_Dust.flac' },
    closedHat: {
      steps: 'x-o-x-o-x-o-x---',
      sound: { volume: 0.5 },
      sample: 'DB_HAT_Creep.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { volume: 0.5 },
      sample: 'DB_OHH_Snap.flac',
    },
    perc: {
      steps: '------o---o-----',
      sound: { volume: 0.4 },
      sample: 'DB_RDE_Pry.flac',
    },
    bass: {
      steps: 'x---------x-----',
      sound: { filter: 3_000, distortion: 0.1 },
      sample: 'DB_808_Spine_F.flac',
    },
    chord: {
      steps: 'x---------------',
      sound: { volume: 0.6, reverb: 0.35 },
      sample: 'DB_SYN_Whomp_D.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { pitch: -1, delay: 0.25, delayDivision: '1/4', bars: 8 },
      sample: 'DB_ATM_Liquid.flac',
    },
  },
}
