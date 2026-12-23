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
    kick: { steps: 'x---------x-----', sample: 'TSP_AMOSS_kick_pong.flac' },
    snare: { steps: '----x-o-----x--o', sample: 'TSP_AMOSS_snare_dust.flac' },
    closedHat: {
      steps: 'x-o-x-o-x-o-x---',
      sound: { volume: 0.5 },
      sample: 'TSP_AMOSS_hat_closed_creep.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { volume: 0.5 },
      sample: 'TSP_AMOSS_hat_open_snapper.flac',
    },
    perc: {
      steps: '------o---o-----',
      sound: { volume: 0.4 },
      sample: 'TSP_AMOSS_ride_pry.flac',
    },
    bass: {
      steps: 'x---------x-----',
      sound: { filter: 3_000, distortion: 0.1 },
      sample: 'TSP_AMOSS_808_spine_F.flac',
    },
    chord: {
      steps: 'x---------------',
      sound: { volume: 0.6, reverb: 0.35 },
      sample: 'TSP_AMOSS_bass_synth_whomp_D.flac',
    },
    fx: {
      steps: '----------------',
      sound: { pitch: -1, delay: 0.25, delayDivision: '1/4' },
      sample: 'JNG_174_FX_Ambience_Liquid.flac',
    },
  },
}
