import type { Preset } from '@/domain/preset.interface.ts'

export const techno: Preset = {
  name: 'Techno',
  folder: 'techno',
  tempo: 130,
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sample: 'BOS_HDT_Kick_One_Shot_Rumble.flac',
    },
    snare: { steps: '----o-------o---', sample: 'dtdk_drum_kit3_clap.flac' },
    closedHat: {
      steps: 'xoxoxoxoxoxoxoxo',
      sound: { volume: 0.3 },
      sample: 'BOS_HDT_Hat_Closed_One_Shot_Feelings.flac',
    },
    openHat: {
      steps: '------x-------x-',
      sound: { volume: 0.4 },
      sample: 'BOS_HDT_Hat_Open_One_Shot_Taste.flac',
    },
    perc: {
      steps: '--o--o----o--o--',
      sample: 'dt2_snare_one_shot_mid_short_rimmie.flac',
    },
    bass: {
      steps: '--x---xx------xx',
      sound: { pitch: -2, distortion: 0.2 },
      sample: 'tp_md_bass_halfstep_G.flac',
    },
    chord: { steps: '----------------', sample: 'ddt_synth_fan_Fm.flac' },
    fx: {
      steps: 'x---------------',
      sample: 'BOS_HDT_130_Synth_Pad_Loop_Ground_Fm.flac',
    },
  },
}
