import { describe, expect, it } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import { TRACK_TYPES } from '@/domain/track-types.ts'

describe('track types', () => {
  it('gives a new groovebox the 8 types in order, with both hats in choke group 1', () => {
    const { tracks } = createGroovebox()

    expect(tracks.map((track) => track.type)).toEqual([
      'kick',
      'snare',
      'closedHat',
      'openHat',
      'perc',
      'bass',
      'chord',
      'fx',
    ])
    expect(tracks.map((track) => track.chokeGroup)).toEqual([
      null,
      null,
      1,
      1,
      null,
      null,
      null,
      null,
    ])
    expect(TRACK_TYPES.map((entry) => entry.label)).toContain('Closed Hat')
  })
})
