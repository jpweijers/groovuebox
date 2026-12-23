import type { Preset } from '@/domain/preset.interface.ts'

/** A light swing: the loop plays straight, so the drums only loosen up a little. */
const HOUSE_SOUND = { swing: 55, swingDivision: 16 } as const

/**
 * Lo-fi house: dusty, jazzy and warm, around a loop of eight bars in G minor. The hats shuffle, the
 * dull clap drags a little, a smoky sax answers, and the compressor works hard enough to make it all
 * pump gently.
 */
export const house: Preset = {
  name: 'House',
  folder: 'house',
  tempo: 115,
  compression: { threshold: -26, ratio: 4, release: 0.15 },
  tracks: {
    kick: {
      steps: 'x---x---x---x---',
      // The thump takes 15 ms to get going, so it starts early to land on the beat
      sound: { ...HOUSE_SOUND, offset: -15, distortion: 0.2 },
      sample: 'MARS_CASS_kick_cassette_tape_thump.flac',
    },
    snare: {
      steps: '----x-------x---',
      sound: { ...HOUSE_SOUND, offset: 6, filter: 1_800, reverb: 0.15 },
      sample: 'MARS_CASS_clap_cassette_tape_bright.flac',
    },
    closedHat: {
      steps: 'x--ox--ox--ox--o',
      sound: { ...HOUSE_SOUND, volume: 0.5, filter: 9_000 },
      sample: 'MARS_CASS_closed_hat_cassette_tape_hiss.flac',
    },
    openHat: {
      steps: '--x---x---x---x-',
      sound: { ...HOUSE_SOUND, volume: 0.35, filter: 9_000 },
      sample: 'MARS_CASS_open_hat_cassette_tape_lite.flac',
    },
    perc: {
      steps: '-----o----o--o--',
      sound: { ...HOUSE_SOUND, volume: 0.6, reverb: 0.15 },
      sample: 'T_TSCR2_conga_perc_oneshot_brick.flac',
    },
    bass: {
      // The loop's own bass is on C until the last beat of every other bar
      steps: '---x--x--x------',
      sound: {
        ...HOUSE_SOUND,
        volume: 0.6,
        decay: 700,
        distortion: 0.15,
        bars: 2,
      },
      sample: 'MARS_DRSAMPLE_Bass_Warm_C1.flac',
    },
    chord: {
      steps: '------x---------',
      // From C down to G, which is in every bar of the loop
      sound: {
        ...HOUSE_SOUND,
        volume: 0.5,
        pitch: -5,
        decay: 1_900,
        filter: 5_000,
        reverb: 0.5,
        delay: 0.3,
        delayDivision: '1/8',
        bars: 2,
      },
      sample: 'SC_SS_sax_note_growl_C.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...HOUSE_SOUND, volume: 0.8, bars: 8 },
      sample: 'SLS_STHP_115_music_loop_house_falling_Gmin.flac',
    },
  },
}
