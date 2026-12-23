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
      sample: 'OS_UMS_kick_direct.flac',
    },
    snare: {
      steps: '--o-x-----o-x---',
      sound: { ...NEO_SOUL_SOUND, offset: 25 },
      sample: 'OS_UMS_rim_paradise.flac',
    },
    closedHat: {
      steps: 'x-o-x-o-x-o-x-oo',
      sound: { ...NEO_SOUL_SOUND, offset: 10, filter: 7_000 },
      sample: 'OS_UMS_hihat_diss.flac',
    },
    openHat: {
      steps: '-------x--------',
      sound: { ...NEO_SOUL_SOUND, volume: 0.6, offset: 10, filter: 7_000 },
      sample: 'OS_UMS_open_hihat_season.flac',
    },
    perc: {
      steps: '------o-------o-',
      sound: { ...NEO_SOUL_SOUND, reverb: 0.1 },
      sample: 'OS_UMS_snap_short.flac',
    },
    bass: {
      steps: 'x------x--o-----',
      sound: { ...NEO_SOUL_SOUND, offset: 20, filter: 1_500 },
      sample: 'JJP_R90SRNB_synth_bass_one_shot_sub_Gm.flac',
    },
    chord: {
      steps: '----------o-----',
      sound: { ...NEO_SOUL_SOUND, filter: 3_500, reverb: 0.3 },
      sample: 'PJ_NJII_Keys_Mellow_electric_piano_Gmin7.flac',
    },
    fx: {
      steps: 'x---------------',
      sound: NEO_SOUL_SOUND,
      sample: 'OS_GHI_80_wherewegoin_Gm.flac',
    },
  },
}
