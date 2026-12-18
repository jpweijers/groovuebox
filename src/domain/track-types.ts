import { ChokeGroup } from '@/domain/choke-groups.enum.ts'

/** What a track is for. Every genre uses the same types in the same order. */
export const TRACK_TYPES = [
  { type: 'kick', label: 'Kick', chokeGroup: ChokeGroup.None },
  { type: 'snare', label: 'Snare', chokeGroup: ChokeGroup.None },
  { type: 'closedHat', label: 'Closed Hat', chokeGroup: ChokeGroup.One },
  { type: 'openHat', label: 'Open Hat', chokeGroup: ChokeGroup.One },
  { type: 'perc', label: 'Perc', chokeGroup: ChokeGroup.None },
  { type: 'bass', label: 'Bass', chokeGroup: ChokeGroup.None },
  { type: 'chord', label: 'Chord', chokeGroup: ChokeGroup.None },
  { type: 'fx', label: 'FX', chokeGroup: ChokeGroup.None },
] as const

export type TrackType = (typeof TRACK_TYPES)[number]['type']

export function trackTypeLabel(type: TrackType): string {
  return TRACK_TYPES.find((entry) => entry.type === type)!.label
}
