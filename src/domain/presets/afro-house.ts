import type { Preset } from '@/domain/preset.interface.ts'

/** A light sixteenth swing, just enough to loosen the percussion. */
const AFRO_HOUSE_SOUND = { swing: 54, swingDivision: 16 } as const

/**
 * Afro house: four on the floor under rolling, syncopated congas, which carry the groove. Open
 * hats on the off-beats, a closed hat that tightens them, a bass that stays off the kick, and a
 * wide pad with a chant or vocal on FX echoing in quarters.
 */
export const afroHouse: Preset = {
  name: 'Afro House',
  folder: 'afro-house',
  tempo: 122,
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      sound: AFRO_HOUSE_SOUND,
      sample: 'FSS_S2MHEV6_Kick_Equanimity.flac',
    },
    snare: {
      steps: '----o-------o---',
      sound: { ...AFRO_HOUSE_SOUND, reverb: 0.15 },
      sample: 'SS_GAT_clap_kwi.flac',
    },
    closedHat: {
      steps: 'o--oo--oo--oo--o',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.3 },
      sample: 'SS_GAT_shaker_kiwii.flac',
    },
    openHat: {
      steps: '--x---x---x---x-',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.3 },
      sample: 'SS_GAT_hihat_open_dede.flac',
    },
    perc: {
      steps: '--x--x-o--x--o-o',
      sound: { ...AFRO_HOUSE_SOUND, reverb: 0.1 },
      sample: 'SS_SAP_perc_conga_mid_high_hard.flac',
    },
    bass: {
      steps: 'x-o---x-o-------',
      sound: { ...AFRO_HOUSE_SOUND, filter: 1_200, pitch: -1, distortion: 0.4 },
      sample: 'SPS_KB_bass_synth_note_step_stopper_Gb.flac',
    },
    chord: {
      steps: '----------------',
      sound: { ...AFRO_HOUSE_SOUND, volume: 0.7, pitch: -1 },
      sample: 'DI_nativetongue_keys_Bmin.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: {
        ...AFRO_HOUSE_SOUND,
        delay: 0.25,
        delayDivision: '1/4',
        volume: 0.7,
      },
      sample: 'FO4_AHV1_122_synth_lead_siniqla_Fmin.flac',
    },
  },
}
