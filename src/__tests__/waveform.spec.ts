import { describe, expect, it } from 'vitest'
import { BAR_COUNT, computeWaveform, type WaveformSample } from '@/audio/waveform.ts'
import { TRACK_PARAMETERS } from '@/domain/sound-parameters.ts'

const SAMPLE_RATE = 6400 // 1 second = 6400 frames, about 25 frames per bar

function sample(fill: (frame: number, length: number) => number, right?: Float32Array) {
  const left = Float32Array.from({ length: SAMPLE_RATE }, (_, i) => fill(i, SAMPLE_RATE))
  return { channels: right ? [left, right] : [left], sampleRate: SAMPLE_RATE } as WaveformSample
}

const settings = {
  volume: TRACK_PARAMETERS.volume.default,
  pitch: TRACK_PARAMETERS.pitch.default,
  decay: TRACK_PARAMETERS.decay.default,
  distortion: TRACK_PARAMETERS.distortion.default,
  filter: TRACK_PARAMETERS.filter.default,
  bitDepth: TRACK_PARAMETERS.bitDepth.default,
  sampleRateReduction: TRACK_PARAMETERS.sampleRateReduction.default,
}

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
    // The source has stopped after 0.2 s of the 1 s sample
    expect(bars.slice(Math.ceil(BAR_COUNT * 0.2)).every((bar) => bar === 0)).toBe(true)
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
