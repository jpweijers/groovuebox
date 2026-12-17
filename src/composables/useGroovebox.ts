import { createGroovebox } from '@/domain/create.ts'
import { TEMPO } from '@/domain/tempo.ts'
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
import { computed, ref, watch } from 'vue'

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

// Keeps the sound in sync: every change to the groovebox reaches the engine through here,
// so functions that change the state don't have to tell the engine about it.
watch(
  () => ({
    tempo: persistedState.value.tempo,
    compression: persistedState.value.compression,
    tracks: persistedState.value.tracks,
    soloedTrackIds: runtimeState.value.soloedTrackIds,
  }),
  (audibleState) => audioEngine.update(audibleState),
  { deep: true, immediate: true, flush: 'sync' },
)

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

  function resetAllTracks(): void {
    stop()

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

  function setTrackChokeGroup(id: string, chokeGroup: ChokeGroup): void {
    const track = findTrack(id)
    if (track) {
      track.chokeGroup = chokeGroup
    }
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
    selectTrack,
    toggleStep,
    clearTrackSequence,
    resetAllTracks,
    resetTrackVelocities,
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
