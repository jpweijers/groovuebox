import { describe, expect, it } from 'vitest'
import { delayTailSeconds } from '@/audio/TrackChannel.ts'

describe('delayTailSeconds', () => {
  it('lets the default feedback ring out for about 1.9 s at a quarter of a second', () => {
    expect(delayTailSeconds(0.35, 0.25)).toBeCloseTo(1.9, 1)
  })

  it('waits longer for more feedback at the same delay time', () => {
    expect(delayTailSeconds(0.95, 0.25)).toBeGreaterThan(delayTailSeconds(0.8, 0.25))
  })

  it('waits one delay time without feedback', () => {
    expect(delayTailSeconds(0, 0.5)).toBe(0.5)
  })
})
