import { ChokeGroup } from '@/domain/choke-groups.enum.ts'

/**
 * What a track is for. Every genre uses the same types in the same order.
 * `followsTempo`: its sample speeds up and slows down with the tempo, pitch included.
 */
export const TRACK_TYPES = [
  { type: 'kick', label: 'Kick', chokeGroup: ChokeGroup.None, followsTempo: false },
  { type: 'snare', label: 'Snare', chokeGroup: ChokeGroup.None, followsTempo: false },
  { type: 'closedHat', label: 'Closed Hat', chokeGroup: ChokeGroup.One, followsTempo: false },
  { type: 'openHat', label: 'Open Hat', chokeGroup: ChokeGroup.One, followsTempo: false },
  { type: 'perc', label: 'Perc', chokeGroup: ChokeGroup.None, followsTempo: true },
  { type: 'bass', label: 'Bass', chokeGroup: ChokeGroup.None, followsTempo: true },
  { type: 'chord', label: 'Chord', chokeGroup: ChokeGroup.None, followsTempo: true },
  { type: 'fx', label: 'FX', chokeGroup: ChokeGroup.None, followsTempo: true },
] as const

export type TrackType = (typeof TRACK_TYPES)[number]['type']

export function trackTypeLabel(type: TrackType): string {
  return TRACK_TYPES.find((entry) => entry.type === type)!.label
}

export function followsTempo(type: TrackType): boolean {
  return TRACK_TYPES.find((entry) => entry.type === type)!.followsTempo
}
