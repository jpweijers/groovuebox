import { describe, expect, it } from 'vitest'
import { KNEE_DB, compressionCurve, makeupGainDb } from '@/audio/compression.ts'

const MIN_DB = -60

/** The output level in dB for an input level in dB, read from the curve's points. */
function outputDb(points: { x: number; y: number }[], inputDb: number): number {
  const x = (inputDb - MIN_DB) / -MIN_DB
  const point = points.find((p) => Math.abs(p.x - x) < 1e-9)
  if (!point) throw new Error(`no point at ${inputDb} dB`)
  return point.y * -MIN_DB + MIN_DB
}

describe('compressionCurve', () => {
  it('uses the browser default knee of 30 dB', () => {
    expect(KNEE_DB).toBe(30)
  })

  it('gives points from 0 to 1 on both axes, from left to right', () => {
    const points = compressionCurve(-40, 9)
    expect(points[0]?.x).toBe(0)
    expect(points[points.length - 1]?.x).toBe(1)
    for (const { x, y } of points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
    }
  })

  it('matches the compressor at -40 dB and 9x', () => {
    const points = compressionCurve(-40, 9)
    const expected = [-48.55, -28.55, -12.01, -7.63]
    ;[-60, -40, -20, 0].forEach((input, i) => {
      expect(Math.abs(outputDb(points, input) - (expected[i] ?? 0))).toBeLessThan(0.05)
    })
  })

  it('matches the compressor at -60 dB and 20x', () => {
    const points = compressionCurve(-60, 20)
    const expected = [-35.67, -20.02, -17.22, -16.22]
    ;[-60, -40, -20, 0].forEach((input, i) => {
      expect(Math.abs(outputDb(points, input) - (expected[i] ?? 0))).toBeLessThan(0.05)
    })
  })

  it('gives output equal to input at a threshold of 0 dB', () => {
    const points = compressionCurve(0, 12)
    for (const { x, y } of points) expect(y).toBeCloseTo(x, 6)
  })
})

describe('makeupGainDb', () => {
  it.each([
    { threshold: -40, ratio: 9, expected: 11.45 },
    { threshold: -18, ratio: 2, expected: 0.61 },
    { threshold: 0, ratio: 9, expected: 0 },
  ])('is $expected dB at $threshold dB and $ratio x', ({ threshold, ratio, expected }) => {
    expect(Math.abs(makeupGainDb(threshold, ratio) - expected)).toBeLessThan(0.05)
  })
})
