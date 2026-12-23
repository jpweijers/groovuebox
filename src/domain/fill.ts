import { parseSteps } from '@/domain/presets.ts'
import type { TrackType } from '@/domain/track-types.ts'
import type { Step } from '@/domain/track.interface.ts'

/**
 * What FILL adds while it is held, for every genre, in the notation of the presets. The snare
 * builds up to sixteenths in the last beat.
 */
export const FILL: Partial<Record<TrackType, Step[]>> = {
  snare: parseSteps('----o---o-o-ooxx'),
  closedHat: parseSteps('oooooooooooooooo'),
}
