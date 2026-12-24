import { describe, expect, it } from 'vitest'
import {
  COLUMN_COUNT,
  EMPTY_MIX_WAVE,
  addMix,
  heardColumns,
  toMixPoints,
  type MixColumn,
  type MixWave,
} from '@/audio/mix-wave.ts'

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

  it('are kept for 3 seconds, and the newest stay', () => {
    const { columns } = measured(35)

    expect(columns).toHaveLength(300)
    expect(columns[0]!.before).toBeCloseTo(0.06)
    expect(columns[299]!.before).toBeCloseTo(0.35)
  })

  it('are never more than 3 seconds after a long time without measuring', () => {
    const first = addMix(EMPTY_MIX_WAVE, steady(0.5, 0.5, 1), 0)
    const { columns } = addMix(first, steady(0.5, 0.5, 3600), 0)

    expect(columns).toHaveLength(300)
    expect(columns.filter(({ before }) => before > 0)).toHaveLength(10)
  })
})

/** Measures every 0.1 s, each time 0.01 louder, so that a level tells when it was measured. */
function measured(count: number): MixWave {
  let wave: MixWave = EMPTY_MIX_WAVE
  for (let i = 1; i <= count; i++) wave = addMix(wave, steady(i / 100, i / 100, i / 10), 0)
  return wave
}

describe('the heard columns', () => {
  it('are the newest 2 seconds without latency', () => {
    const wave = measured(35)

    expect(COLUMN_COUNT).toBe(200)
    expect(heardColumns(wave, 0)).toEqual(wave.columns.slice(-200))
  })

  it('are all there are without latency in the first 2 seconds', () => {
    const wave = measured(5)

    expect(wave.columns).toHaveLength(50)
    expect(heardColumns(wave, 0)).toEqual(wave.columns)
  })

  it('leave out what is not heard yet', () => {
    const wave = measured(35)

    expect(heardColumns(wave, 0.3)).toEqual(wave.columns.slice(-230, -30))
  })

  it('leave out a column that is only partly heard', () => {
    const wave = measured(35)

    expect(heardColumns(wave, 0.005)).toEqual(wave.columns.slice(-201, -1))
  })

  it('are still 2 seconds at a latency of 1 second', () => {
    const wave = measured(35)

    expect(heardColumns(wave, 1)).toEqual(wave.columns.slice(0, 200))
    expect(heardColumns(wave, 1)).toHaveLength(200)
  })

  it.each([0.5, 0.7, 1])('are none until the latency of %d s has passed', (latency) => {
    expect(heardColumns(measured(5), latency)).toEqual([])
  })
})

/** The `x,y` pairs of a points string. */
function pairs(points: string) {
  return points.split(' ').map((pair) => pair.split(',').map(Number) as [number, number])
}

const column = (before: number, after: number, reductionDb: number): MixColumn => ({
  before,
  after,
  reductionDb,
})

describe('the points of the mix picture', () => {
  it('are a flat wave in the middle and a reduction line at the top without columns', () => {
    const { before, after, reduction } = toMixPoints([])

    for (const wave of [before, after]) {
      expect(pairs(wave)).toHaveLength(2 * COLUMN_COUNT)
      expect(pairs(wave).every(([, y]) => y === 50)).toBe(true)
    }
    expect(pairs(reduction)).toHaveLength(COLUMN_COUNT)
    expect(pairs(reduction).every(([, y]) => y === 0)).toBe(true)
  })

  it('run x from 0 to 100 over 200 points, along the top and back along the bottom', () => {
    const { before, reduction } = toMixPoints([])
    const wave = pairs(before)
    const top = wave.slice(0, COLUMN_COUNT)
    const bottom = wave.slice(COLUMN_COUNT)

    expect(top[0]![0]).toBe(0)
    expect(top[COLUMN_COUNT - 1]![0]).toBe(100)
    expect(bottom[0]![0]).toBe(100)
    expect(bottom[COLUMN_COUNT - 1]![0]).toBe(0)
    expect(top.map(([x]) => x)).toEqual(bottom.map(([x]) => x).reverse())
    expect(pairs(reduction)[0]![0]).toBe(0)
    expect(pairs(reduction)[COLUMN_COUNT - 1]![0]).toBe(100)
  })

  it('draw before and after around the middle and the reduction from the top', () => {
    const columns = Array.from({ length: COLUMN_COUNT }, () => column(0.5, 0.25, -12))
    const { before, after, reduction } = toMixPoints(columns)

    expect(pairs(before)[0]![1]).toBe(25)
    expect(pairs(before)[COLUMN_COUNT]![1]).toBe(75)
    expect(pairs(after)[0]![1]).toBe(37.5)
    expect(pairs(after)[COLUMN_COUNT]![1]).toBe(62.5)
    expect(pairs(reduction)[0]![1]).toBe(50)
  })

  it('pad fewer than 200 columns with silence on the left', () => {
    const { before, reduction } = toMixPoints([column(1, 1, -24), column(1, 1, -24)])
    const top = pairs(before).slice(0, COLUMN_COUNT)

    expect(top.slice(0, COLUMN_COUNT - 2).every(([, y]) => y === 50)).toBe(true)
    expect(top.slice(-2).map(([, y]) => y)).toEqual([0, 0])
    expect(
      pairs(reduction)
        .map(([, y]) => y)
        .slice(-3),
    ).toEqual([0, 100, 100])
  })

  it('cut off what does not fit, keeping the newest', () => {
    const columns = [
      column(1, 1, 0),
      ...Array.from({ length: COLUMN_COUNT }, () => column(0, 0, 0)),
    ]
    const top = pairs(toMixPoints(columns).before).slice(0, COLUMN_COUNT)

    expect(top.every(([, y]) => y === 50)).toBe(true)
  })

  it('clip levels above 1 and a reduction below -24 dB', () => {
    const { before, after, reduction } = toMixPoints([column(3, 1.5, -60)])

    expect(pairs(before)[COLUMN_COUNT - 1]![1]).toBe(0)
    expect(pairs(before)[COLUMN_COUNT]![1]).toBe(100)
    expect(pairs(after)[COLUMN_COUNT - 1]![1]).toBe(0)
    expect(pairs(reduction)[COLUMN_COUNT - 1]![1]).toBe(100)
  })
})
