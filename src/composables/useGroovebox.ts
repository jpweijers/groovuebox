import { createGroovebox } from '@/domain/create.ts'
import { PRESETS, applyPreset } from '@/domain/presets.ts'
import { TEMPO } from '@/domain/tempo.ts'
import type {
  GrooveBoxState,
  PersistedState,
  RuntimeState,
} from '@/domain/groovebox-state.interface.ts'
import { SCHEDULER_INTERVAL_MS, SequenceScheduler } from '@/audio/SequenceScheduler.ts'
import { createWorkerTicker } from '@/audio/tickers.ts'
import { audioEngine, type AudibleState } from '@/audio/AudioEngine.ts'
import { throttlePerFrame } from '@/composables/throttlePerFrame.ts'
import {
  COMPRESSION_PARAMETERS,
  TRACK_PARAMETERS,
  toAllowedValue,
  toCompression,
  toTrackParameters,
  type CompressionParameterName,
  type TrackParameterName,
  type TrackParameters,
} from '@/domain/sound-parameters.ts'
import type { Track } from '@/domain/track.interface.ts'
import { watchDebounced } from '@vueuse/core'
import { computed, ref, watch } from 'vue'

const STORAGE_KEY = 'groovebox'

/** The saved groovebox as it was last read or written, to skip writing it unchanged. */
let savedJson: string | null = readSaved()

function readSaved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function load(): PersistedState {
  if (savedJson === null) return createGroovebox()

  try {
    return JSON.parse(savedJson) as PersistedState
  } catch {
    return createGroovebox()
  }
}

/** Writes the groovebox to `localStorage`, unless it is saved like this already. */
function save(): void {
  const json = JSON.stringify(persistedState.value)
  if (json === savedJson) return

  try {
    localStorage.setItem(STORAGE_KEY, json)
    savedJson = json
  } catch {
    // Storage full or blocked: the groovebox still works, it just isn't kept
  }
}

const persistedState = ref<PersistedState>(load())
const runtimeState = ref<RuntimeState>({
  isPlaying: false,
  currentStep: 0,
  currentHits: {},
  soloedTrackIds: [],
})

// Saves from before track types point at samples that no longer exist: start them afresh
if (persistedState.value.tracks.some((track) => !track.type)) {
  persistedState.value = createGroovebox()
}

// Saved grooveboxes can predate a sound parameter or its current limits
persistedState.value.compression = toCompression(persistedState.value.compression)
for (const track of persistedState.value.tracks) {
  Object.assign(track, toTrackParameters(track))
}

// Saving is synchronous and serializes everything: not on every turn of a knob, but once it has
// rested for 500 ms. Leaving the page saves a pending change at once.
watchDebounced(persistedState, save, { deep: true, debounce: 500 })
window.addEventListener('pagehide', save)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') save()
})

const state = computed<GrooveBoxState>(() => ({ ...persistedState.value, ...runtimeState.value }))
const selectedTrack = computed<Track>(
  () => persistedState.value.tracks[persistedState.value.selectedTrack]!,
)

const scheduler = new SequenceScheduler({
  ticker: createWorkerTicker(SCHEDULER_INTERVAL_MS),
  getTempo: () => persistedState.value.tempo,
  getTracks: () => persistedState.value.tracks,
  onStep: (step: number) => {
    runtimeState.value.currentStep = step
  },
  onHit: ({ trackId, chokeGroup, pitch, decay }) => {
    const hits = runtimeState.value.currentHits

    // The engine cuts off the others in the group at this moment too
    if (chokeGroup) {
      for (const track of persistedState.value.tracks) {
        if (track.chokeGroup === chokeGroup) delete hits[track.id]
      }
    }

    hits[trackId] = { startedAt: performance.now(), pitch, decay }
  },
})

// Keeps the sound in sync: every change to the groovebox reaches the engine through here,
// so functions that change the state don't have to tell the engine about it.
// At most once per frame while a knob turns: hits read the settings when they are scheduled,
// so a change that arrives a frame later is fine.
const updateEngine = throttlePerFrame((audibleState: AudibleState) =>
  audioEngine.update(audibleState),
)
watch(
  () => ({
    tempo: persistedState.value.tempo,
    compression: persistedState.value.compression,
    tracks: persistedState.value.tracks,
    soloedTrackIds: runtimeState.value.soloedTrackIds,
  }),
  (audibleState) => updateEngine(audibleState),
  { deep: true, immediate: true, flush: 'sync' },
)

// In the background iOS keeps the audio running but slows the scheduler's timer down, so it plays
// one hit per tick: stop when the app goes off screen. iOS also pauses the audio and often only
// lets it resume during a tap: stopping when it comes back means the next tap on Play wakes it.
document.addEventListener('visibilitychange', () => {
  if (!runtimeState.value.isPlaying) return

  if (document.visibilityState === 'hidden' || !audioEngine.isRunning) useGroovebox().stop()
})

export function useGroovebox() {
  function selectTrack(index: number) {
    persistedState.value.selectedTrack = index
  }

  function toggleStep(id: string, index: number) {
    const track = findTrack(id)
    if (track) {
      track.steps[index]!.active = !track.steps[index]!.active
    }
  }

  /** Clears every track and sound parameter, staying on the current preset. */
  function resetAllTracks(): void {
    stop()

    persistedState.value = createGroovebox(PRESETS[currentPresetIndex()])
    runtimeState.value = {
      isPlaying: false,
      currentStep: 0,
      currentHits: {},
      soloedTrackIds: [],
    }
  }

  /** Where the current preset is in `PRESETS`. A name that is no longer there counts as the first. */
  function currentPresetIndex(): number {
    return Math.max(
      0,
      PRESETS.findIndex((preset) => preset.name === persistedState.value.preset),
    )
  }

  /**
   * Loads a preset, keeping track ids so the engine keeps its channels.
   * Playback carries on, or stays stopped.
   */
  function loadPreset(index: number): void {
    persistedState.value = applyPreset(persistedState.value, PRESETS[index]!)
    runtimeState.value.soloedTrackIds = []
  }

  /** Brings back the groove of the current preset. */
  function resetToStartingGroove(): void {
    loadPreset(currentPresetIndex())
  }

  function nextPreset(): void {
    loadPreset((currentPresetIndex() + 1) % PRESETS.length)
  }

  function previousPreset(): void {
    loadPreset((currentPresetIndex() - 1 + PRESETS.length) % PRESETS.length)
  }

  async function play(): Promise<void> {
    if (runtimeState.value.isPlaying) return

    runtimeState.value.isPlaying = true

    try {
      if (await audioEngine.start()) scheduler.start()
    } catch (error) {
      runtimeState.value.isPlaying = false
      throw error
    }
  }

  function stop(): void {
    scheduler.stop()
    audioEngine.stop()
    runtimeState.value.isPlaying = false
    runtimeState.value.currentHits = {}
  }

  function findTrack(id: string): Track | undefined {
    return persistedState.value.tracks.find((track) => track.id === id)
  }

  function setTrackParameter<Name extends TrackParameterName>(
    id: string,
    name: Name,
    value: TrackParameters[Name],
  ): void {
    const track = findTrack(id)
    if (!track) return

    const parameters: TrackParameters = track
    parameters[name] = toAllowedValue(TRACK_PARAMETERS[name], value) as TrackParameters[Name]
  }

  function setCompressionParameter(name: CompressionParameterName, value: number): void {
    const { compression } = persistedState.value
    compression[name] = toAllowedValue(COMPRESSION_PARAMETERS[name], value)
  }

  function setBpm(bpm: number): void {
    persistedState.value.tempo = Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(bpm)))
  }

  function toggleMute(id: string): void {
    const track = findTrack(id)
    if (track) {
      track.muted = !track.muted
    }
  }

  function toggleSolo(id: string): void {
    const soloedTrack = runtimeState.value.soloedTrackIds.find((track) => track === id)

    runtimeState.value.soloedTrackIds = soloedTrack ? [] : [id]
  }

  function isTrackSoloed(id: string): boolean {
    const track = findTrack(id)
    if (track) {
      return runtimeState.value.soloedTrackIds.includes(track.id)
    }
    return false
  }

  function setTrackVelocity(id: string, step: number, velocity: number): void {
    const track = findTrack(id)
    if (track) {
      track.steps[step]!.velocity = velocity
    }
  }

  return {
    state,
    selectedTrack,
    selectTrack,
    toggleStep,
    resetAllTracks,
    resetToStartingGroove,
    nextPreset,
    previousPreset,
    play,
    stop,
    setTrackParameter,
    setCompressionParameter,
    setBpm,
    toggleMute,
    toggleSolo,
    isTrackSoloed,
    setTrackVelocity,
  }
}
