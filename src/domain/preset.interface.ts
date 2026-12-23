import type { Compression, Master, TrackParameters } from '@/domain/sound-parameters.ts'
import type { TrackType } from '@/domain/track-types.ts'

/** What one track plays and how it sounds in a preset. Sound parameters left out stay at their defaults. */
interface PresetTrack {
  /** One character per step: `x` a hit, `o` a soft hit, `-` a rest. */
  steps: string
  sound?: Partial<TrackParameters>
  /** File name in the preset's sample folder. Without one, the track is silent. */
  sample?: string
}

/** A complete starting groove. Tracks are matched by type, because track ids are random. */
export interface Preset {
  name: string
  /** The preset's folder in `public/samples/`. */
  folder: string
  tempo: number
  tracks: Partial<Record<TrackType, PresetTrack>>
  compression?: Partial<Compression>
  master?: Partial<Master>
}
