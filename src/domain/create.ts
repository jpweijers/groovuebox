import { TEMPO } from '@/domain/tempo.ts'
import { STEP_COUNT } from '@/domain/steps.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import { toCompression, toTrackParameters } from '@/domain/sound-parameters.ts'
import type { Track } from '@/domain/track.interface.ts'
import type { ChokeGroup } from '@/domain/choke-groups.enum.ts'

interface CreateTrackInput {
  name: string
  url?: string
  chokeGroup?: ChokeGroup
}

const tracks: CreateTrackInput[] = [
  { name: 'Kick', url: '/samples/kick.wav' },
  { name: 'Snare', url: '/samples/snare.wav' },
  { name: 'Close Hat', url: '/samples/hh.wav', chokeGroup: 1 },
  { name: 'Open Hat', url: '/samples/oh.wav', chokeGroup: 1 },
  { name: 'Jazz', url: '/samples/jazz.wav' },
  { name: 'Bass', url: '/samples/bass_80_gm.wav' },
  { name: 'Track 7' },
  { name: 'Track 8' },
]

export function createGroovebox(): PersistedState {
  return {
    selectedTrack: 0,
    tempo: TEMPO.default,
    tracks: tracks.map(createTrack),
    compression: toCompression(),
  }
}

function createTrack({ name, url, chokeGroup }: CreateTrackInput): Track {
  return {
    id: self.crypto.randomUUID(),
    name,
    sampleUrl: url ?? '',
    steps: Array.from({ length: STEP_COUNT }, () => ({ active: false, velocity: 1 })),
    chokeGroup: chokeGroup ?? null,
    muted: false,
    ...toTrackParameters(),
  }
}
