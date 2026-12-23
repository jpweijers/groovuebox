import type { Preset } from '@/domain/preset.interface.ts'

export const techno: Preset = {
  name: 'Techno',
  folder: 'techno',
  tempo: 130,
  master: { pump: 0.5 },
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sample: 'TK_KCK_Rumble.flac',
    },
    snare: { steps: '----o-------o---', sample: 'TK_CLP_Kit3.flac' },
    closedHat: {
      steps: 'xoxoxoxoxoxoxoxo',
      sound: { volume: 0.3 },
      sample: 'TK_HAT_Feel.flac',
    },
    openHat: {
      steps: '------x-------x-',
      sound: { volume: 0.4 },
      sample: 'TK_OHH_Taste.flac',
    },
    perc: {
      steps: '--o--o----o--o--',
      sample: 'TK_RIM_Short.flac',
    },
    bass: {
      steps: '--x---xx------xx',
      sound: { pitch: -2, distortion: 0.2 },
      sample: 'TK_BAS_Half_G.flac',
    },
    chord: { steps: '----------------', sample: 'TK_SYN_Fan_Fm.flac' },
    fx: {
      steps: 'x---------------',
      sound: { bars: 8 },
      sample: 'TK_PAD_Ground_Fm.flac',
    },
  },
}
