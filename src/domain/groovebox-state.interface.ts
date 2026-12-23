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

/** The hit of a track that is sounding, as it was when it started, and how far it got. */
export interface CurrentHit {
  /** `performance.now()` at the moment the hit was heard. */
  startedAt: number
  pitch: number
  attack: number
  hold: number
  decay: number
  /** The tempo at which its sample plays at its own speed, or `null` if it ignores the tempo. */
  presetTempo: number | null
  /** How many times as fast as at `presetTempo` it plays now. */
  speed: number
  /** `performance.now()` at the moment it got this speed. */
  speedSince: number
  /** How many seconds it had played by then, counted at `presetTempo`. */
  playedBefore: number
}

/** A button that does something for as long as it is held. */
export type PerformanceButton = 'fill' | 'repeat' | 'throw' | 'tape'

export interface RuntimeState {
  heldButtons: PerformanceButton[]
  isPlaying: boolean
  currentStep: number
  /** By track id. A track plays one hit at a time. */
  currentHits: Record<string, CurrentHit>
  soloedTrackIds: string[]
  /** The track that THROW sends into the echo: the one selected when it was pressed. */
  thrownTrackId: string | null
}

export type GrooveBoxState = PersistedState & RuntimeState
