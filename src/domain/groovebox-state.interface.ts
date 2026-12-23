import type { Compression, Master } from '@/domain/sound-parameters.ts'
import type { Track } from '@/domain/track.interface.ts'

export interface PersistedState {
  /** The name of the current preset. */
  preset: string
  tempo: number
  selectedTrack: number
  tracks: Track[]
  compression: Compression
  master: Master
}

/** The hit of a track that is sounding, as it was when it started. */
export interface CurrentHit {
  /** `performance.now()` at the moment the hit was heard. */
  startedAt: number
  pitch: number
  attack: number
  hold: number
  decay: number
}

export interface RuntimeState {
  isPlaying: boolean
  currentStep: number
  /** By track id. A track plays one hit at a time. */
  currentHits: Record<string, CurrentHit>
  soloedTrackIds: string[]
}

export type GrooveBoxState = PersistedState & RuntimeState
