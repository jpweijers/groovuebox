import type { Preset } from '@/domain/preset.interface.ts'

/** A light swing, so the drums drag along lazily with the loop. */
const TRIP_HOP_SOUND = { swing: 56, swingDivision: 16 } as const

/**
 * Trip-hop around a synth loop of eight bars, pitched down, which moves between F and C. The drums
 * are heavy and lazy: a stumbling kick and a snare behind the beat with a ghost note. The bass stays
 * on C, the one note that fits every bar of the loop, and a reversed vocal swells into the bars on F.
 */
export const tripHop: Preset = {
  name: 'Trip Hop',
  folder: 'triphop',
  tempo: 85,
  tracks: {
    kick: {
      steps: 'x------x-xx-----',
      sound: TRIP_HOP_SOUND,
      sample: 'thdt_kick_dark.flac',
    },
    snare: {
      steps: '----x-------x--o',
      sound: { ...TRIP_HOP_SOUND, offset: 12, reverb: 0.2 },
      sample: 'thdt_snare_live_classic.flac',
    },
    closedHat: {
      steps: 'x-x-o-xox-x-o---',
      sound: { ...TRIP_HOP_SOUND, volume: 0.4 },
      sample: 'shs_eerie_tape_hat_closed_Hold.flac',
    },
    openHat: {
      steps: '--------------x-',
      sound: { ...TRIP_HOP_SOUND, volume: 0.3 },
      sample: 'shs_eerie_tape_hat_open_Sam.flac',
    },
    perc: {
      steps: '-----o--------o-',
      sound: {
        ...TRIP_HOP_SOUND,
        volume: 0.7,
        delay: 0.25,
        delayDivision: '1/8',
      },
      sample: 'thdt_rim_live_roomy.flac',
    },
    bass: {
      steps: 'x---------x-----',
      // From C sharp down to the loop's C
      sound: { ...TRIP_HOP_SOUND, volume: 0.6, pitch: -1, decay: 1_800 },
      sample: 'thdt_bass_electric_warm_Cs.flac',
    },
    chord: {
      // A reversed swell of three beats: from here it peaks on the first beat of the next bar
      steps: '----x-----------',
      sound: { ...TRIP_HOP_SOUND, volume: 0.6, reverb: 0.2, bars: 4 },
      sample: 'nw_echoes_vocal_one_shot_fx_reverse_rip_F.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...TRIP_HOP_SOUND, volume: 0.5, pitch: -2, bars: 8 },
      sample: 'SO_HX_95_synth_masonic_Dmaj.flac',
    },
  },
}
