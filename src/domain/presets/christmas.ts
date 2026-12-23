import type { Preset } from '@/domain/preset.interface.ts'

/** A full triplet shuffle on the sixteenths, like the melody and the sleigh bells. */
const CHRISTMAS_SOUND = { swing: 67, swingDivision: 16 } as const

/**
 * Christmas: a slow, swaying shuffle around a bell melody of four bars in A flat major. The kick and
 * bass follow the melody's rhythm, the snare lands on 2 and 4, and a polar wind blows underneath.
 * Sleigh bells take the place of the hats, which hide two voices for players to find.
 */
export const christmas: Preset = {
  name: 'Christmas',
  folder: 'christmas',
  tempo: 77,
  tracks: {
    kick: { steps: 'x--x---ox--x----', sound: CHRISTMAS_SOUND, sample: 'XM_KCK_Dusty_01.flac' },
    snare: {
      steps: '----x-------x---',
      sound: { ...CHRISTMAS_SOUND, reverb: 0.2 },
      sample: 'XM_SNR_Crack_04.flac',
    },
    closedHat: {
      // An easter egg, so no steps and an innocent file name: a voice, from 60 ms into the sample
      steps: '----------------',
      sound: { ...CHRISTMAS_SOUND, offset: -60, reverb: 0.25 },
      sample: 'XM_HAT_Closed_01.flac',
    },
    openHat: {
      // An easter egg, so no steps: Santa's three times "ho", in eighths, from 90 ms into the sample
      steps: '----------------',
      sound: { ...CHRISTMAS_SOUND, volume: 0.6, offset: -90, reverb: 0.25 },
      sample: 'XM_HAT_Open_01.flac',
    },
    perc: {
      steps: 'x---------------',
      sound: { ...CHRISTMAS_SOUND, volume: 0.4, bars: 4 },
      sample: 'ESM_Christmas_Loop_Sleigh_Jingle_Bell_Shuffle_77.flac',
    },
    bass: {
      steps: 'x--x----x--x----',
      // From F up to the melody's A flat
      sound: { ...CHRISTMAS_SOUND, volume: 0.7, pitch: 3 },
      sample: 'XM_BASS_Floor_F.flac',
    },
    chord: {
      steps: 'x---------------',
      sound: { ...CHRISTMAS_SOUND, volume: 0.8, bars: 4 },
      sample: 'VOX_KPE_77_pluck_synth_bell_christmas_Ab.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...CHRISTMAS_SOUND, volume: 0.35, bars: 4 },
      sample: 'ESM_Christmas_Loop_Cold_Winter_Wind_77.flac',
    },
  },
}
