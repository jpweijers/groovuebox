import type { Preset } from '@/domain/preset.interface.ts'

/**
 * Drill: dark and half-time, around a loop of sixteen bars, pitched down to D sharp minor and 143
 * BPM. The snare lands on beat 3 with a late answer, and the hats play threes against it. The loop
 * has a gliding bass of its own, so the bass track only doubles the start of every other bar.
 */
export const drill: Preset = {
  name: 'Drill',
  folder: 'drill',
  tempo: 143,
  tracks: {
    kick: {
      steps: 'x-----x-----x---',
      sound: { volume: 0.8 },
      sample: 'OS_STU_kick_stoked.flac',
    },
    snare: {
      steps: '--------x-----o-',
      sound: { reverb: 0.2 },
      sample: 'UKD_snare_metallic.flac',
    },
    closedHat: {
      steps: 'x--x--x-x--x--xo',
      sound: { volume: 0.4 },
      sample: 'X10_CTD_hihat_lambo.flac',
    },
    openHat: {
      steps: '----------x-----',
      sound: { volume: 0.35 },
      sample: 'AB_DRT_AxLi_Hat_One_Shot_Open_Chop.flac',
    },
    perc: {
      // Two shakes in one sample: at this pitch the second one lands on the next step
      steps: '----o-------o---',
      sound: { volume: 0.7, pitch: 3, reverb: 0.15 },
      sample: 'BOS_TDA_Percussion_Shaker_One_Shot_Shaky.flac',
    },
    bass: {
      steps: 'x---------------',
      sound: { volume: 0.8, bars: 2 },
      sample: '91V_TB_bass_synth_guitarlike_Ds.flac',
    },
    chord: {
      steps: '----------------',
      sound: { volume: 0.5, reverb: 0.3, bars: 4 },
      sample: 'KMRBI_NGD_vocal_choir_one_shot_entrance_Ds.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { volume: 0.8, pitch: -3, bars: 16 },
      sample: 'KMRBI_TDM_170_songstarter_loop_regulate_Fsm.flac',
    },
  },
}
