import type { ChokeGroup } from '@/domain/choke-groups.enum.ts'
import type { TrackParameters } from '@/domain/sound-parameters.ts'

export interface Step {
  active: boolean
  velocity: number
}

export interface Track extends TrackParameters {
  id: string
  name: string
  sampleUrl: string
  steps: Step[]
  chokeGroup: ChokeGroup | null
  muted: boolean
}
