import { describe, expect, it } from 'vitest'
import { COLUMN_COUNT, EMPTY_MIX_WAVE, addMix, type MixWave } from '@/audio/mix-wave.ts'

const SAMPLE_RATE = 48_000
const COLUMN_SAMPLES = 480

/** A measurement of steady levels that ends at `time`. */
function steady(before: number, after: number, time: number, columns = 10) {
  const length = columns * COLUMN_SAMPLES
  return {
    before: new Float32Array(length).fill(before),
    after: new Float32Array(length).fill(after),
    sampleRate: SAMPLE_RATE,
    time,
  }
}

/** The reduction in every column of one measurement. They must all be the same. */
function reductionDb(before: number, after: number, makeupDb = 0): number {
  const { columns } = addMix(EMPTY_MIX_WAVE, steady(before, after, 1), makeupDb)
  expect(columns).toHaveLength(10)
  expect(new Set(columns.map((column) => column.reductionDb)).size).toBe(1)
  return columns[0]!.reductionDb
}

describe('the gain reduction', () => {
  it.each([
    { name: 'equal signals', before: 0.5, after: 0.5, makeupDb: 0, expected: 0 },
    { name: 'half the level', before: 0.5, after: 0.25, makeupDb: 0, expected: -6.02 },
    {
      name: 'equal signals with 6 dB make-up gain',
      before: 0.5,
      after: 0.5,
      makeupDb: 6,
      expected: -6,
    },
    { name: 'silence', before: 0, after: 0, makeupDb: 6, expected: 0 },
    { name: 'before just below -60 dB', before: 0.00099, after: 0.0001, makeupDb: 6, expected: 0 },
    { name: 'a louder after', before: 0.25, after: 0.5, makeupDb: 0, expected: 0 },
  ])('is $expected dB for $name', ({ before, after, makeupDb, expected }) => {
    expect(reductionDb(before, after, makeupDb)).toBeCloseTo(expected, 2)
  })
})

describe('the columns', () => {
  it('hold the highest peak of their 10 ms, also when it is negative', () => {
    const mix = steady(0, 0, 0.03, 3)
    mix.before[COLUMN_SAMPLES] = -0.8
    mix.before[2 * COLUMN_SAMPLES - 1] = 0.3
    mix.after[2 * COLUMN_SAMPLES] = 0.6

    const { columns } = addMix(EMPTY_MIX_WAVE, mix, 0)

    expect(columns.map(({ before }) => before)).toEqual([0, expect.closeTo(0.8), 0])
    expect(columns.map(({ after }) => after)).toEqual([0, 0, expect.closeTo(0.6)])
  })

  it('are added once when measurements overlap', () => {
    const first = addMix(EMPTY_MIX_WAVE, steady(0.1, 0.1, 1), 0)
    const again = addMix(first, steady(0.2, 0.2, 1), 0)
    const next = addMix(again, steady(0.2, 0.2, 1.03), 0)

    expect(again.columns).toEqual(first.columns)
    expect(next.columns.map(({ before }) => before)).toEqual([
      ...Array.from({ length: 10 }, () => expect.closeTo(0.1)),
      ...Array.from({ length: 3 }, () => expect.closeTo(0.2)),
    ])
  })

  it('wait until their 10 ms are complete', () => {
    const first = addMix(EMPTY_MIX_WAVE, steady(0.1, 0.1, 1), 0)
    const halfway = addMix(first, steady(0.2, 0.2, 1.005), 0)
    const complete = addMix(halfway, steady(0.2, 0.2, 1.01), 0)

    expect(halfway.columns).toHaveLength(10)
    expect(complete.columns).toHaveLength(11)
  })

  it('are silent for time that was not measured', () => {
    const first = addMix(EMPTY_MIX_WAVE, steady(0.5, 0.5, 1), 0)
    const { columns } = addMix(first, steady(0.5, 0.5, 1.3), 0)

    expect(columns).toHaveLength(40)
    expect(columns.slice(10, 30)).toEqual(
      Array.from({ length: 20 }, () => ({ before: 0, after: 0, reductionDb: 0 })),
    )
    expect(columns.slice(30).every(({ before }) => before === 0.5)).toBe(true)
  })

  it('are never more than 200, and the newest stay', () => {
    let wave: MixWave = EMPTY_MIX_WAVE
    for (let i = 1; i <= 25; i++) wave = addMix(wave, steady(i / 100, i / 100, i / 10), 0)

    expect(COLUMN_COUNT).toBe(200)
    expect(wave.columns).toHaveLength(200)
    expect(wave.columns[0]!.before).toBeCloseTo(0.06)
    expect(wave.columns[199]!.before).toBeCloseTo(0.25)
  })

  it('are never more than 200 after a long time without measuring', () => {
    const first = addMix(EMPTY_MIX_WAVE, steady(0.5, 0.5, 1), 0)
    const { columns } = addMix(first, steady(0.5, 0.5, 3600), 0)

    expect(columns).toHaveLength(200)
    expect(columns.filter(({ before }) => before > 0)).toHaveLength(10)
  })
})
