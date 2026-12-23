import type { Preset } from '@/domain/preset.interface.ts'

const BOOM_BAP_SOUND = { swing: 58, swingDivision: 16 } as const

export const boomBap: Preset = {
  name: 'Boom Bap',
  folder: 'boom-bap',
  tempo: 77,
  tracks: {
    kick: {
      steps: 'x------x--x-----',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_KCK_Dusty_01.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: BOOM_BAP_SOUND,
      sample: 'BB_SNR_Crack_04.flac',
    },
    closedHat: {
      steps: 'x-o-x-oox-o-x---',
      sound: { ...BOOM_BAP_SOUND, volume: 0.5 },
      sample: 'BB_HAT_Closed_02.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { ...BOOM_BAP_SOUND, volume: 0.4 },
      sample: 'BB_HAT_Open_01.flac',
    },
    perc: {
      // In the gaps between the hats, leading into each snare
      steps: '---x-------x---o',
      sound: { ...BOOM_BAP_SOUND, volume: 0.5 },
      sample: 'cd2_oneshot_percussion_shaker_low_crunch_match.flac',
    },
    bass: {
      // From F up to the loop's B. Every other bar, because the loop leaves B in its last one
      steps: 'x------x--------',
      sound: { ...BOOM_BAP_SOUND, volume: 0.6, pitch: 6, bars: 2 },
      sample: 'SM_RJL_electric_bass_floor_F.flac',
    },
    chord: {
      // Every other bar, like the bass, so it stays out of the loop's last one
      steps: '------x---------',
      sound: { ...BOOM_BAP_SOUND, volume: 0.7, decay: 1_800, reverb: 0.2, bars: 2 },
      sample: 'PJ_OMNIII_Electric_Piano_Souful_Keys_Chord_Bmin.flac',
    },
    fx: {
      steps: 'x---------------',
      // Named 154 BPM, but it plays in half-time: four bars at 77
      sound: { ...BOOM_BAP_SOUND, volume: 0.8, bars: 4 },
      sample: 'MADLIB_154_songstarter_drift_Bmin.flac',
    },
  },
}
