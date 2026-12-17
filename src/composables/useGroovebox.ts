import { createGroovebox } from '@/domain/create.ts'
import type {
  GrooveBoxState,
  PersistedState,
  RuntimeState,
} from '@/domain/groovebox-state.interface.ts'
import { SequencerScheduler } from '@/audio/SequenceScheduler.ts'
import { audioEngine } from '@/audio/AudioEngine.ts'
import type { ChokeGroup } from '@/domain/choke-groups.enum.ts'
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
import { useStorage } from '@vueuse/core'
import { computed, ref } from 'vue'

const persistedState = useStorage<PersistedState>('groovebox', createGroovebox())
const runtimeState = ref<RuntimeState>({ isPlaying: false, currentStep: 0, soloedTrackIds: [] })

// Saved grooveboxes can predate a sound parameter or its current limits
persistedState.value.compression = toCompression(persistedState.value.compression)
for (const track of persistedState.value.tracks) {
  Object.assign(track, toTrackParameters(track))
}

const state = computed<GrooveBoxState>(() => ({ ...persistedState.value, ...runtimeState.value }))

const scheduler = new SequencerScheduler({
  getTempo: () => persistedState.value.tempo,
  getTracks: () => persistedState.value.tracks,
  onStep: (step: number) => {
    runtimeState.value.currentStep = step
  },
})
let samplesLoaded = false

/**
 * Sends a sound parameter to the track's effects chain, which keeps it until it changes.
 * `null`: not part of that chain. The scheduler reads the current value for every hit,
 * to decide when it plays (swing, offset) or how that one hit sounds (pitch, decay).
 */
const engineSetters: {
  [Name in TrackParameterName]: ((id: string, value: TrackParameters[Name]) => void) | null
} = {
  volume: (id, value) => audioEngine.setTrackVolume(id, value),
  pan: (id, value) => audioEngine.setTrackPan(id, value),
  reverb: (id, value) => audioEngine.setTrackReverb(id, value),
  pitch: null,
  filter: (id, value) => audioEngine.setTrackFilter(id, value),
  decay: null,
  distortion: (id, value) => audioEngine.setTrackDistortion(id, value),
  delay: (id, value) => audioEngine.setTrackDelay(id, value),
  delayFeedback: (id, value) => audioEngine.setTrackDelayFeedback(id, value),
  delayDivision: (id, value) => audioEngine.setTrackDelayTime(id, value),
  bitDepth: (id, value) => audioEngine.setTrackBitDepth(id, value),
  sampleRateReduction: (id, value) => audioEngine.setTrackSampleRateReduction(id, value),
  swing: null,
  swingDivision: null,
  offset: null,
}

function applyTrackParameter<Name extends TrackParameterName>(track: Track, name: Name): void {
  const parameters: TrackParameters = track
  engineSetters[name]?.(track.id, parameters[name])
}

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

  function clearTrackSequence(id: string) {
    const track = findTrack(id)
    if (!track) return
    for (const step of track.steps) {
      step.active = false
    }
  }

  async function resetAllTracks(): Promise<void> {
    scheduler.stop()
    await audioEngine.close()

    samplesLoaded = false

    persistedState.value = createGroovebox()
    runtimeState.value = {
      isPlaying: false,
      currentStep: 0,
      soloedTrackIds: [],
    }
  }

  function resetTrackVelocities(id: string) {
    const track = findTrack(id)
    if (!track) return
    for (const step of track.steps) {
      step.velocity = 1
    }
  }

  async function loadSamples(): Promise<void> {
    if (samplesLoaded) return

    const definitions = persistedState.value.tracks
      .filter((track) => track.sampleUrl)
      .map((track) => ({ id: track.id, url: track.sampleUrl }))

    await audioEngine.loadSamples(definitions)

    // Delay times are derived from the tempo, so it has to be set before the tracks
    audioEngine.setBpm(persistedState.value.tempo)
    audioEngine.setCompressor(persistedState.value.compression)

    for (const track of persistedState.value.tracks) {
      if (track.sampleUrl) {
        for (const name of Object.keys(engineSetters) as TrackParameterName[]) {
          applyTrackParameter(track, name)
        }
      }
    }

    samplesLoaded = true
  }

  async function play(): Promise<void> {
    if (runtimeState.value.isPlaying) return

    await audioEngine.resume()
    await loadSamples()
    _syncAudibleTracks()

    runtimeState.value.isPlaying = true
    scheduler.start()
  }

  async function stop(): Promise<void> {
    scheduler.stop()
    audioEngine.stop()
    runtimeState.value.isPlaying = false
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
    applyTrackParameter(track, name)
  }

  function setCompressionParameter(name: CompressionParameterName, value: number): void {
    const { compression } = persistedState.value
    compression[name] = toAllowedValue(COMPRESSION_PARAMETERS[name], value)
    audioEngine.setCompressor(compression)
  }

  function setTrackChokeGroup(id: string, chokeGroup: ChokeGroup): void {
    const track = findTrack(id)
    if (track) {
      track.chokeGroup = chokeGroup
    }
  }

  function setBpm(bpm: number): void {
    persistedState.value.tempo = Math.min(240, Math.max(40, Math.round(bpm)))
    audioEngine.setBpm(persistedState.value.tempo)

    for (const track of persistedState.value.tracks) {
      applyTrackParameter(track, 'delayDivision')
    }
  }

  function toggleMute(id: string): void {
    const track = findTrack(id)
    if (track) {
      track.muted = !track.muted
    }
    _syncAudibleTracks()
  }

  function toggleSolo(id: string): void {
    const soloedTrack = runtimeState.value.soloedTrackIds.find((track) => track === id)

    runtimeState.value.soloedTrackIds = soloedTrack ? [] : [id]

    _syncAudibleTracks()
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

  function _syncAudibleTracks(): void {
    for (const track of persistedState.value.tracks) {
      audioEngine.setTrackMute(track.id, !_isTrackAudible(track))
    }
  }

  function _isTrackAudible(track: Track): boolean {
    const soloedIds = runtimeState.value.soloedTrackIds

    return soloedIds.length > 0 ? soloedIds.includes(track.id) : !track.muted
  }

  return {
    state,
    selectTrack,
    toggleStep,
    clearTrackSequence,
    resetAllTracks,
    resetTrackVelocities,
    loadSamples,
    play,
    stop,
    setTrackParameter,
    setCompressionParameter,
    setTrackChokeGroup,
    setBpm,
    toggleMute,
    toggleSolo,
    isTrackSoloed,
    setTrackVelocity,
  }
}
