import type { Preset } from '@/domain/preset.interface.ts'

/** The shuffle measured in the loop: its in-between sixteenths come a quarter step late. */
const UK_GARAGE_SOUND = { swing: 62, swingDivision: 16 } as const

/**
 * UK garage: a two-step around a dark loop of eight bars, which moves between F sharp and G and has
 * its own bass. The kick skips beats 2, 3 and 4, the snare holds 2 and 4, and the hats shuffle.
 */
export const ukGarage: Preset = {
  name: 'UK Garage',
  folder: 'uk-garage',
  tempo: 135,
  tracks: {
    kick: {
      steps: 'x---------x-----',
      sound: UK_GARAGE_SOUND,
      sample: 'SHADOW_UKSG_kick_Clean_Move.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: UK_GARAGE_SOUND,
      sample: 'STCR2_UKGB_Snare_Heat.flac',
    },
    closedHat: {
      steps: '--x-------x---xo',
      sound: { ...UK_GARAGE_SOUND, volume: 0.5 },
      sample: 'tp_dg_hat_hottap.flac',
    },
    openHat: {
      steps: '------x---------',
      sound: { ...UK_GARAGE_SOUND, volume: 0.5 },
      sample: 'DS_SG3_drum_hat_open_give_me_high.flac',
    },
    perc: {
      steps: '-------------o--',
      sound: { ...UK_GARAGE_SOUND, volume: 0.5 },
      sample: 'agdk_perc_dull.flac',
    },
    bass: {
      steps: 'x--x--x---x-----',
      // From F up to the loop's F sharp, and only in every other bar: the loop is in G in between
      sound: { ...UK_GARAGE_SOUND, volume: 0.6, pitch: 1, bars: 2 },
      sample: '91V_BLIKA_bass_synth_deeper_donk_F.flac',
    },
    chord: {
      steps: '------x---------',
      sound: { ...UK_GARAGE_SOUND, volume: 0.3, reverb: 0.8, delay: 0.85, bars: 4 },
      sample: '91V_UKR_vocal_one_shot_yeah_sweet_dry_Fs.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...UK_GARAGE_SOUND, volume: 0.7, bars: 8 },
      sample: '91V_SGR_135_bass_synth_combo_all_in_phrygian_Fs.flac',
    },
  },
}
