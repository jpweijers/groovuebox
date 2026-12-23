import { describe, expect, it } from 'vitest'
import { CRACKLE_SECONDS, createCrackle } from '@/audio/crackle.ts'

const SAMPLE_RATE = 48_000
const LENGTH = SAMPLE_RATE * CRACKLE_SECONDS

/** A repeatable random source, spread evenly from 0 to 1. */
function seededRandom(seed = 1): () => number {
  return () => {
    seed = (seed * 48_271) % 2_147_483_647
    return seed / 2_147_483_647
  }
}

describe('createCrackle', () => {
  it('makes 8 seconds at the given sample rate', () => {
    expect(createCrackle(SAMPLE_RATE, seededRandom())).toHaveLength(8 * SAMPLE_RATE)
  })

  it('stays within -1 to 1', () => {
    const samples = createCrackle(SAMPLE_RATE, seededRandom())

    expect(samples.every((sample) => Math.abs(sample) <= 1)).toBe(true)
  })

  it('has pops that stand out from the noise, spread over the loop', () => {
    const samples = createCrackle(SAMPLE_RATE, seededRandom())
    /** Seconds in which something is ten times louder than the average. */
    const average = samples.reduce((sum, sample) => sum + Math.abs(sample), 0) / samples.length
    const loudSeconds = Array.from({ length: CRACKLE_SECONDS }, (_, second) =>
      samples
        .subarray(second * SAMPLE_RATE, (second + 1) * SAMPLE_RATE)
        .some((sample) => Math.abs(sample) > 10 * average),
    )

    expect(loudSeconds).toEqual(Array.from({ length: CRACKLE_SECONDS }, () => true))
  })

  it('has many more soft ticks than loud pops', () => {
    const samples = createCrackle(SAMPLE_RATE, seededRandom())
    /** How often it gets this loud, counting what follows within 5 ms as the same click. */
    const clicksAbove = (level: number) => {
      let count = 0
      let last = -Infinity
      samples.forEach((sample, index) => {
        if (Math.abs(sample) < level) return
        if (index - last > 0.005 * SAMPLE_RATE) count++
        last = index
      })
      return count
    }

    expect(clicksAbove(0.3)).toBeGreaterThan(0)
    expect(clicksAbove(0.05)).toBeGreaterThan(5 * clicksAbove(0.3))
  })

  it('has noise between the pops', () => {
    const samples = createCrackle(SAMPLE_RATE, seededRandom())

    expect(samples.filter((sample) => sample !== 0).length).toBeGreaterThan(0.99 * LENGTH)
  })

  it('carries a pop at the end on at the start, so the loop has no seam', () => {
    // 0.5 makes the noise silent. Then every pop starts just before the end
    let calls = 0
    const samples = createCrackle(SAMPLE_RATE, () => (calls++ < LENGTH ? 0.5 : 0.99999))

    expect(samples.subarray(0, 10).some((sample) => sample !== 0)).toBe(true)
    // Nothing starts in the middle
    expect(samples.subarray(LENGTH / 4, LENGTH / 2).every((sample) => sample === 0)).toBe(true)
  })
})
