import { createGroovebox } from '@/domain/create.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import { PRESETS, presetSampleUrl } from '@/domain/presets.ts'
import {
  toCompression,
  toMaster,
  toTrackParameters,
  type Compression,
  type Master,
  type TrackParameters,
} from '@/domain/sound-parameters.ts'
import { STEP_COUNT } from '@/domain/steps.ts'
import { toAllowedTempo } from '@/domain/tempo.ts'
import type { Track } from '@/domain/track.interface.ts'
import { TRACK_TYPES } from '@/domain/track-types.ts'

/** A save that can be opened. It can predate a sound parameter or its current limits. */
type SavedGroovebox = Omit<PersistedState, 'compression' | 'master' | 'tracks'> & {
  compression?: Partial<Compression>
  master?: Partial<Master>
  tracks: (Omit<Track, keyof TrackParameters> & Partial<TrackParameters>)[]
}

/**
 * Reads a saved groovebox, completing sound parameters it doesn't have and bringing values back
 * within their limits. Gives a new groovebox if there is no save, or if it can't be opened.
 */
export function parseGroovebox(json: string | null): PersistedState {
  const saved = parseJson(json)
  if (!isSavedGroovebox(saved)) return createGroovebox()

  const preset = PRESETS.find(({ name }) => name === saved.preset)

  return {
    ...saved,
    tempo: toAllowedTempo(saved.tempo),
    compression: toCompression(saved.compression),
    master: toMaster(saved.master),
    tracks: saved.tracks.map((track) => ({
      ...track,
      ...toTrackParameters(track),
      // Samples only come from presets, and the preset's may have changed since the save
      sampleUrl: preset ? presetSampleUrl(preset, track.type) : track.sampleUrl,
    })),
  }
}

function parseJson(json: string | null): unknown {
  try {
    return json === null ? null : JSON.parse(json)
  } catch {
    return null
  }
}

/** Checks what the app can't run without. The sound parameters are completed afterwards. */
function isSavedGroovebox(value: unknown): value is SavedGroovebox {
  return (
    isObject(value) &&
    typeof value.tempo === 'number' &&
    TRACK_TYPES.some((_, index) => index === value.selectedTrack) &&
    isOptionalObject(value.compression) &&
    isOptionalObject(value.master) &&
    Array.isArray(value.tracks) &&
    value.tracks.length === TRACK_TYPES.length &&
    // Also false for saves from before track types, whose samples no longer exist
    value.tracks.every((track, index) => isTrack(track) && track.type === TRACK_TYPES[index]!.type)
  )
}

function isTrack(value: unknown): value is Record<string, unknown> {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.sampleUrl === 'string' &&
    Array.isArray(value.steps) &&
    value.steps.length === STEP_COUNT &&
    value.steps.every(isStep)
  )
}

function isStep(value: unknown): boolean {
  return isObject(value) && typeof value.active === 'boolean' && typeof value.velocity === 'number'
}

function isOptionalObject(value: unknown): boolean {
  return value === undefined || isObject(value)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
