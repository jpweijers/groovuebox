import { describe, expect, it } from 'vitest'
import {
  BAR_COUNT,
  computeApproximateWaveform,
  computeWaveform,
  displaySeconds,
  halveBars,
  hitEnd,
  makeWaveformCopies,
  type WaveformSample,
  type WaveformSettings,
} from '@/audio/waveform.ts'
import { TRACK_PARAMETERS } from '@/domain/sound-parameters.ts'

const SAMPLE_RATE = 6400 // 1 second = 6400 frames, about 25 frames per bar

function sample(fill: (frame: number, length: number) => number, right?: Float32Array) {
  const left = Float32Array.from({ length: SAMPLE_RATE }, (_, i) => fill(i, SAMPLE_RATE))
  return { channels: right ? [left, right] : [left], sampleRate: SAMPLE_RATE } as WaveformSample
}

const settings = {
  volume: TRACK_PARAMETERS.volume.default,
  pitch: TRACK_PARAMETERS.pitch.default,
  attack: TRACK_PARAMETERS.attack.default,
  hold: TRACK_PARAMETERS.hold.default,
  decay: TRACK_PARAMETERS.decay.default,
  distortion: TRACK_PARAMETERS.distortion.default,
  filter: TRACK_PARAMETERS.filter.default,
  bitDepth: TRACK_PARAMETERS.bitDepth.default,
  sampleRateReduction: TRACK_PARAMETERS.sampleRateReduction.default,
}

describe('halveBars', () => {
  it('makes 127 bars of 254, each the higher of its two', () => {
    // Pairs of 0 and 253, 1 and 252, …: the higher one is the second, and then goes down by one
    const bars = Array.from({ length: BAR_COUNT }, (_, index) =>
      index % 2 ? BAR_COUNT - 1 - (index - 1) / 2 : index / 2,
    )

    const halved = halveBars(bars)

    expect(halved).toHaveLength(127)
    expect(halved.slice(0, 3)).toEqual([253, 252, 251])
    expect(halved[126]).toBe(127)
  })

  it('also takes the first of two when that is the higher', () => {
    expect(halveBars([5, 1, 2, 3])).toEqual([5, 3])
  })

  it('leaves no bars as they are', () => {
    expect(halveBars([])).toEqual([])
  })
})

describe('computeWaveform', () => {
  it('gives 254 bars whose height is the highest peak in their slice', () => {
    // A ramp from 0 to 1: the peak of each slice is at its end
    const bars = computeWaveform(
      sample((i, n) => i / (n - 1)),
      settings,
    )

    expect(BAR_COUNT).toBe(254)
    expect(bars).toHaveLength(BAR_COUNT)
    expect(bars[BAR_COUNT - 1]).toBeCloseTo(1, 5)
    expect(bars[0]).toBeCloseTo(25 / 6399, 5)
  })

  it('uses the size of negative peaks', () => {
    expect(
      computeWaveform(
        sample(() => -0.5),
        settings,
      )[10],
    ).toBeCloseTo(0.5)
  })

  it('averages left and right before taking the peak', () => {
    const right = new Float32Array(SAMPLE_RATE).fill(-0.5)
    const bars = computeWaveform(
      sample(() => 0.5, right),
      settings,
    )

    expect(Math.max(...bars)).toBeCloseTo(0)
  })

  it('does not scale quiet samples up', () => {
    expect(
      Math.max(
        ...computeWaveform(
          sample(() => 0.1),
          settings,
        ),
      ),
    ).toBeCloseTo(0.1)
  })

  it('halves the bars at half volume', () => {
    const bars = computeWaveform(
      sample(() => 0.8),
      { ...settings, volume: 0.5 },
    )

    expect(bars[30]).toBeCloseTo(0.4)
  })

  it('empties the right half an octave up', () => {
    const bars = computeWaveform(
      sample(() => 0.8),
      { ...settings, pitch: 12 },
    )

    expect(bars.slice(0, BAR_COUNT / 2).every((bar) => bar > 0.7)).toBe(true)
    expect(bars.slice(BAR_COUNT / 2).every((bar) => bar === 0)).toBe(true)
  })

  it('pushes the end off the display an octave down', () => {
    const bars = computeWaveform(
      sample((i, n) => (i < n / 2 ? 0 : 0.8)),
      { ...settings, pitch: -12 },
    )

    expect(bars.every((bar) => bar === 0)).toBe(true)
  })

  it('silences the end with a short decay', () => {
    const bars = computeWaveform(
      sample(() => 0.8),
      { ...settings, decay: 200 },
    )

    expect(bars[0]).toBeGreaterThan(0.5)
    // The source has stopped after 0.202 s of the 1 s sample: the attack and then the decay
    expect(bars.slice(Math.ceil(BAR_COUNT * 0.202)).every((bar) => bar === 0)).toBe(true)
  })

  it('lowers the first bars with a long attack', () => {
    const bars = computeWaveform(
      sample(() => 0.8),
      { ...settings, attack: 500 },
    )

    expect(bars[0]).toBeLessThan(0.05)
    // Halfway up, a quarter of the way along
    expect(bars[63]).toBeCloseTo(0.4, 1)
    expect(bars[200]).toBeCloseTo(0.8)
  })

  it('stays at full height while the hit is held, then decays', () => {
    const bars = computeWaveform(
      sample(() => 0.8),
      { ...settings, attack: 100, hold: 300, decay: 200 },
    )

    // Held from 0.1 to 0.4 s, silent from 0.6 s
    for (const bar of bars.slice(26, 101)) expect(bar).toBeCloseTo(0.8)
    expect(bars[127]).toBeLessThan(0.02)
    expect(bars[127]).toBeGreaterThan(0)
    expect(Math.max(...bars.slice(153))).toBe(0)
  })

  it('returns no bars for an empty sample', () => {
    expect(computeWaveform({ channels: [], sampleRate: SAMPLE_RATE }, settings)).toEqual(
      Array.from({ length: BAR_COUNT }, () => 0),
    )
  })

  it('silences quiet parts at 1 bit and keeps loud ones', () => {
    const bars = computeWaveform(
      sample((i, n) => (i < n / 2 ? 0.3 : 0.8)),
      { ...settings, bitDepth: 1 },
    )

    expect(bars[10]).toBe(0)
    expect(bars[Math.floor(BAR_COUNT * 0.75)]).toBe(1)
  })

  it('rounds to the steps of a lower bit depth', () => {
    const bars = computeWaveform(
      sample(() => 0.4),
      { ...settings, bitDepth: 3 },
    )

    // 3 bits: steps of 0.25
    expect(bars[10]).toBeCloseTo(0.5)
  })

  it('holds samples at a higher rate reduction', () => {
    // A ramp, so every frame differs: held frames repeat the first value of their group
    const ramp = sample((i, n) => i / n)
    const plain = computeWaveform(ramp, { ...settings, bitDepth: 16 })
    const held = computeWaveform(ramp, { ...settings, sampleRateReduction: 32 })

    // Bar 10 is frames 252 to 277: the last value of a bar is no longer reached
    expect(held[10]).toBeLessThan(plain[10]!)
    // and it is the start of the last group of 32 frames inside the bar
    expect(held[10]).toBeCloseTo(256 / SAMPLE_RATE, 3)
  })

  it('raises quiet parts with drive', () => {
    const bars = computeWaveform(
      sample(() => 0.1),
      { ...settings, distortion: 1 },
    )

    expect(bars[10]).toBeGreaterThan(0.3)
  })

  it('leaves the signal alone without drive', () => {
    expect(
      computeWaveform(
        sample(() => 0.1),
        settings,
      )[10],
    ).toBeCloseTo(0.1)
  })

  describe('filter', () => {
    const tone = (hz: number) => sample((i) => 0.8 * Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE))
    const loudest = (bars: number[]) => Math.max(...bars.slice(8))

    it('nearly removes a high tone below the cutoff', () => {
      const bars = computeWaveform(tone(1500), { ...settings, filter: 100 })

      expect(loudest(bars)).toBeLessThan(0.02)
    })

    it('keeps a low tone', () => {
      const bars = computeWaveform(tone(20), { ...settings, filter: 100 })

      expect(loudest(bars)).toBeGreaterThan(0.7)
    })

    it('leaves the signal alone with the filter wide open', () => {
      expect(loudest(computeWaveform(tone(1500), settings))).toBeGreaterThan(0.75)
    })
  })
})

/**
 * 12 seconds: low and high tones, noise and a few sharp hits, within full scale. At 16 kHz, where
 * the exact run doesn't filter with the FILTER wide open, at any pitch.
 */
function longSample(): WaveformSample {
  const sampleRate = 16_000
  const seconds = 12
  let seed = 1
  const noise = () => {
    seed = (seed * 48_271) % 2_147_483_647
    return (seed / 2_147_483_647) * 2 - 1
  }
  const hits = [0.1, 2.7, 5.1, 7.35, 9.9]

  const channel = Float32Array.from({ length: seconds * sampleRate }, (_, i) => {
    const time = i / sampleRate
    // The low tone swells and fades, so the bars differ along the width
    const low = 0.3 * Math.sin(2 * Math.PI * 55 * time) * Math.sin((Math.PI * time) / seconds)
    const high = time > seconds / 2 ? 0.15 * Math.sin(2 * Math.PI * 5_000 * time) : 0
    let hit = 0
    for (const start of hits) {
      const since = time - start
      if (since >= 0) hit += 0.4 * Math.exp(-since / 0.01) * Math.sin(2 * Math.PI * 1_200 * since)
    }
    return low + high + hit + 0.08 * noise()
  })

  return { channels: [channel], sampleRate }
}

/** How far apart two pictures are: the worst bar, and the average over all bars. */
function difference(actual: number[], expected: number[]) {
  const errors = expected.map((bar, i) => Math.abs((actual[i] ?? 0) - bar))
  return {
    worst: Math.max(...errors),
    average: errors.reduce((sum, error) => sum + error, 0) / errors.length,
  }
}

describe('computeApproximateWaveform', () => {
  const long = longSample()
  const copies = makeWaveformCopies(long)!

  const cases: Partial<WaveformSettings>[] = [
    {},
    ...[0, 0.25, 0.7].map((volume) => ({ volume })),
    ...[-12, -7, -1, 1, 5, 12].map((pitch) => ({ pitch })),
    ...[0, 20, 100, 500, 1_999].map((decay) => ({ decay })),
    ...[0.1, 0.5, 1].map((distortion) => ({ distortion })),
    ...[1, 2, 4, 8, 12].map((bitDepth) => ({ bitDepth })),
    { volume: 0.6, pitch: 12, decay: 100 },
    { pitch: -12, distortion: 1, bitDepth: 4 },
    { pitch: 7, decay: 800, distortion: 0.4 },
    { decay: 50, distortion: 1, bitDepth: 2 },
    { volume: 0.8, pitch: -5, decay: 1_200, distortion: 0.7, bitDepth: 6 },
    { pitch: 12, decay: 20, distortion: 1, bitDepth: 1 },
    { attack: 500 },
    { hold: 1_000, decay: 500 },
    { attack: 300, hold: 2_000, decay: 100 },
    { attack: 100, hold: 700, decay: 1_200, pitch: -5 },
  ]

  it.each(cases)('stays close to the exact run with %o', (changes) => {
    const values = { ...settings, ...changes }
    const { worst, average } = difference(
      computeApproximateWaveform(copies, values),
      computeWaveform(long, values),
    )

    expect(worst).toBeLessThanOrEqual(0.1)
    expect(average).toBeLessThanOrEqual(0.01)
  })

  const filtered: Partial<WaveformSettings>[] = [
    ...[20, 60, 200, 500, 1_000, 1_900, 2_100, 3_000, 5_000, 8_000, 12_000, 20_000].map(
      (filter) => ({ filter }),
    ),
    ...[2, 4, 8, 16, 32].map((sampleRateReduction) => ({ sampleRateReduction })),
    { filter: 200, sampleRateReduction: 32 },
    { filter: 3_000, sampleRateReduction: 8 },
    { filter: 100, volume: 0.5 },
    { filter: 500, pitch: 12 },
    { filter: 500, pitch: -12 },
    { filter: 1_000, decay: 100 },
    { filter: 200, distortion: 1 },
    { filter: 3_000, distortion: 1 },
    { filter: 200, bitDepth: 2 },
    { filter: 3_000, bitDepth: 4 },
    { sampleRateReduction: 32, distortion: 1, bitDepth: 2 },
    { volume: 0.8, pitch: -5, decay: 1_200, distortion: 0.7, bitDepth: 6, filter: 800 },
    { pitch: 7, distortion: 0.4, bitDepth: 8, filter: 4_000, sampleRateReduction: 4 },
    { pitch: 12, decay: 50, distortion: 1, bitDepth: 1, filter: 20, sampleRateReduction: 32 },
  ]

  // As the display shows them: DRIVE and the filter can push a peak above full height
  const limited = (bars: number[]) => bars.map((bar) => Math.min(1, bar))

  it.each(filtered)('stays close to the exact run on average with %o', (changes) => {
    const values = { ...settings, ...changes }
    const { average } = difference(
      limited(computeApproximateWaveform(copies, values)),
      limited(computeWaveform(long, values)),
    )

    expect(average).toBeLessThanOrEqual(0.05)
  })

  it.each([
    { filter: 1_000, attack: 500 },
    { filter: 1_000, hold: 500, decay: 200 },
    { filter: 1_000, attack: 100, hold: 300, decay: 200, pitch: 5 },
    { sampleRateReduction: 32, attack: 100, hold: 300, decay: 200 },
  ])('follows the envelope closely on a steady sample with %o', (changes) => {
    const steady = {
      channels: [new Float32Array(2 * SAMPLE_RATE).fill(0.8)],
      sampleRate: SAMPLE_RATE,
    }
    const values = { ...settings, ...changes }

    const { worst } = difference(
      computeApproximateWaveform(makeWaveformCopies(steady)!, values),
      computeWaveform(steady, values),
    )

    expect(worst).toBeLessThanOrEqual(0.05)
  })

  it('averages left and right', () => {
    const left = new Float32Array(2 * SAMPLE_RATE).fill(0.5)
    const right = new Float32Array(2 * SAMPLE_RATE).fill(-0.5)
    const stereo = makeWaveformCopies({ channels: [left, right], sampleRate: SAMPLE_RATE })!

    expect(Math.max(...computeApproximateWaveform(stereo, settings))).toBe(0)
  })

  it('has no copies of a sample of up to 1 second', () => {
    const lasting = (frames: number) =>
      makeWaveformCopies({ channels: [new Float32Array(frames)], sampleRate: SAMPLE_RATE })

    expect(lasting(0)).toBeNull()
    expect(lasting(SAMPLE_RATE)).toBeNull()
    expect(lasting(SAMPLE_RATE + 1)).not.toBeNull()
    expect(makeWaveformCopies({ channels: [], sampleRate: SAMPLE_RATE })).toBeNull()
  })
})

describe('a sample above full scale', () => {
  it.each([1.5, -1.5])('is clipped at %f by the crusher, in both runs', (level) => {
    const loud = {
      channels: [new Float32Array(2 * SAMPLE_RATE).fill(level)],
      sampleRate: SAMPLE_RATE,
    }
    // A low enough cutoff for the averaged copy, high enough to let a steady level through
    const values = { ...settings, bitDepth: 4, filter: 1_000 }

    const exact = computeWaveform(loud, values)
    const approximate = computeApproximateWaveform(makeWaveformCopies(loud)!, values)

    expect(exact[100]).toBeCloseTo(1)
    expect(approximate[100]).toBeCloseTo(1)
  })
})

describe('how long a sample lasts', () => {
  const second = { channels: [new Float32Array(SAMPLE_RATE)], sampleRate: SAMPLE_RATE }
  const empty = { channels: [], sampleRate: SAMPLE_RATE }

  it('is its own length on the display', () => {
    expect(displaySeconds(second)).toBe(1)
    expect(displaySeconds(empty)).toBe(0)
  })

  it('ends a hit when its attack, hold and decay have passed', () => {
    const shape = { pitch: 0, attack: 100, hold: 200, decay: 300 }

    expect(hitEnd(second, shape).envelopeSeconds).toBeCloseTo(0.6)
    // At the maximum decay there is no fade, so nothing ends the hit early
    expect(hitEnd(second, { ...shape, decay: 2_000 }).envelopeSeconds).toBe(Infinity)
  })

  it('ends a hit with its sample, which the pitch shortens', () => {
    const envelope = { attack: 2, hold: 0, decay: 2_000 }

    expect(hitEnd(second, { ...envelope, pitch: 0 }).sampleSeconds).toBe(1)
    expect(hitEnd(second, { ...envelope, pitch: 12 }).sampleSeconds).toBe(0.5)
    expect(hitEnd(empty, { ...envelope, pitch: 0 }).sampleSeconds).toBe(0)
  })
})
