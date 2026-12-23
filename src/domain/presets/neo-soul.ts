import type { Preset } from '@/domain/preset.interface.ts'

/** Loose sixteenths, a bit more swing than jazz. */
const NEO_SOUL_SOUND = { swing: 60, swingDivision: 16 } as const

/**
 * Neo soul in the D'Angelo style: the drunk feel. The kick stays on the grid while the snare, hats
 * and bass each drag behind it by a different amount, so the groove leans back without falling
 * apart. Warm, darkened keys sit underneath in a little room.
 */
export const neoSoul: Preset = {
  name: 'Neo Soul',
  folder: 'neo-soul',
  tempo: 80,
  tracks: {
    kick: {
      steps: 'x-----x-x-----o-',
      sound: NEO_SOUL_SOUND,
      sample: 'NS_KCK_Direct.flac',
    },
    snare: {
      steps: '--o-x-----o-x---',
      sound: { ...NEO_SOUL_SOUND, volume: 0.8, offset: 25 },
      sample: 'NS_RIM_Paradise.flac',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-oo',
      sound: { ...NEO_SOUL_SOUND, volume: 0.6, offset: 10, filter: 7_000 },
      sample: 'NS_HAT_Diss.flac',
    },
    openHat: {
      steps: '-------x--------',
      sound: { ...NEO_SOUL_SOUND, volume: 0.6, offset: 10, filter: 7_000 },
      sample: 'NS_OHH_Season.flac',
    },
    perc: {
      steps: '------o-------o-',
      sound: { ...NEO_SOUL_SOUND, volume: 0.8, reverb: 0.1 },
      sample: 'NS_SNP_Short.flac',
    },
    bass: {
      steps: 'x------x--o-----',
      sound: { ...NEO_SOUL_SOUND, offset: 20, filter: 1_500 },
      sample: 'NS_BAS_Sub_G.flac',
    },
    chord: {
      steps: '----------o-----',
      sound: { ...NEO_SOUL_SOUND, filter: 3_500, reverb: 0.3 },
      sample: 'NS_KEY_Mellow_Gm7.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: { ...NEO_SOUL_SOUND, bars: 8 },
      sample: 'NS_LP_Wherego_Gm.flac',
    },
  },
}
