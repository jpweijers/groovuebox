import { createGroovebox } from '@/domain/create.ts'
import { PRESETS, applyPreset } from '@/domain/presets.ts'
import { parseGroovebox } from '@/domain/saved-groovebox.ts'
import { tempoSpeed, toAllowedTempo } from '@/domain/tempo.ts'
import { changeTempo } from '@/domain/current-hit.ts'
import type {
  GrooveBoxState,
  PerformanceButton,
  PersistedState,
  RuntimeState,
} from '@/domain/groovebox-state.interface.ts'
import { SCHEDULER_INTERVAL_MS, SequenceScheduler } from '@/audio/SequenceScheduler.ts'
import { createWorkerTicker } from '@/audio/tickers.ts'
import { audioEngine, type AudibleState } from '@/audio/AudioEngine.ts'
import { throttlePerFrame } from '@/composables/throttlePerFrame.ts'
import {
  COMPRESSION_PARAMETERS,
  MASTER_PARAMETERS,
  TRACK_PARAMETERS,
  toAllowedValue,
  type CompressionParameterName,
  type MasterParameterName,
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

const persistedState = ref<PersistedState>(parseGroovebox(savedJson))
const runtimeState = ref<RuntimeState>({
  isPlaying: false,
  currentStep: 0,
  currentHits: {},
  soloedTrackIds: [],
  heldButtons: [],
  thrownTrackId: null,
})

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

/** Where the current preset is in `PRESETS`. A name that is no longer there counts as the first. */
function currentPresetIndex(): number {
  return Math.max(
    0,
    PRESETS.findIndex((preset) => preset.name === persistedState.value.preset),
  )
}

const presetTempo = computed(() => PRESETS[currentPresetIndex()]!.tempo)

const scheduler = new SequenceScheduler({
  ticker: createWorkerTicker(SCHEDULER_INTERVAL_MS),
  getTempo: () => persistedState.value.tempo,
  getPresetTempo: () => presetTempo.value,
  getTracks: () => persistedState.value.tracks,
  isFilling: () => runtimeState.value.heldButtons.includes('fill'),
  isRepeating: () => runtimeState.value.heldButtons.includes('repeat'),
  onStep: (step: number) => {
    runtimeState.value.currentStep = step
  },
  onHit: ({ trackId, chokeGroup, pitch, attack, hold, decay, tempo, presetTempo }) => {
    const hits = runtimeState.value.currentHits

    // The engine cuts off the others in the group at this moment too
    if (chokeGroup) {
      for (const track of persistedState.value.tracks) {
        if (track.chokeGroup === chokeGroup) delete hits[track.id]
      }
    }

    const startedAt = performance.now()
    hits[trackId] = {
      startedAt,
      pitch,
      attack,
      hold,
      decay,
      presetTempo,
      speed: tempoSpeed(presetTempo, tempo),
      speedSince: startedAt,
      playedBefore: 0,
    }
  },
  onTempo: (tempo) => {
    const now = performance.now()
    for (const hit of Object.values(runtimeState.value.currentHits)) changeTempo(hit, tempo, now)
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
    master: persistedState.value.master,
    tracks: persistedState.value.tracks,
    soloedTrackIds: runtimeState.value.soloedTrackIds,
    thrownTrackId: runtimeState.value.thrownTrackId,
    heldButtons: runtimeState.value.heldButtons,
  }),
  (audibleState) => updateEngine(audibleState),
  { deep: true, immediate: true, flush: 'sync' },
)

// A finger that was on a button may never be reported as lifted once the app is off screen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return

  runtimeState.value.heldButtons = []
  runtimeState.value.thrownTrackId = null
})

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
      // A finger that is on a button stays there
      heldButtons: runtimeState.value.heldButtons,
      thrownTrackId: null,
    }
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

  function setMasterParameter(name: MasterParameterName, value: number): void {
    const { master } = persistedState.value
    master[name] = toAllowedValue(MASTER_PARAMETERS[name], value)
  }

  function setBpm(bpm: number): void {
    persistedState.value.tempo = toAllowedTempo(bpm)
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

  function holdButton(button: PerformanceButton): void {
    if (runtimeState.value.heldButtons.includes(button)) return

    runtimeState.value.heldButtons.push(button)
    if (button === 'throw' && runtimeState.value.isPlaying) {
      runtimeState.value.thrownTrackId = selectedTrack.value.id
    }
  }

  function releaseButton(button: PerformanceButton): void {
    runtimeState.value.heldButtons = runtimeState.value.heldButtons.filter(
      (held) => held !== button,
    )
    if (button === 'throw') runtimeState.value.thrownTrackId = null
  }

  return {
    state,
    presetTempo,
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
    setMasterParameter,
    setBpm,
    toggleMute,
    toggleSolo,
    isTrackSoloed,
    setTrackVelocity,
    holdButton,
    releaseButton,
  }
}
