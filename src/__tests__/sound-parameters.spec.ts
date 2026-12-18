import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  COMPRESSION_PARAMETERS,
  TRACK_PARAMETERS,
  toAllowedValue,
  toCompression,
  toTrackParameters,
  type RangeParameter,
  type SoundParameter,
} from '@/domain/sound-parameters.ts'

const parameters: [string, SoundParameter][] = Object.entries({
  ...TRACK_PARAMETERS,
  ...COMPRESSION_PARAMETERS,
})

describe('sound parameters', () => {
  it.each(parameters)('%s has an allowed default', (_name, parameter) => {
    expect(toAllowedValue(parameter, parameter.default)).toBe(parameter.default)
  })

  it('only use a logarithmic scale above 0', () => {
    for (const [name, parameter] of parameters) {
      if (parameter.kind === 'range' && parameter.scale === 'log') {
        expect(parameter.min, name).toBeGreaterThan(0)
      }
    }
  })

  it('moves values that are out of range to the nearest limit', () => {
    expect(toAllowedValue(TRACK_PARAMETERS.filter, 0)).toBe(20)
    expect(toAllowedValue(TRACK_PARAMETERS.pan, 3)).toBe(1)
  })

  it.each([undefined, null, Number.NaN, '12'])('replaces %s by the default', (value) => {
    expect(toAllowedValue(TRACK_PARAMETERS.bitDepth, value)).toBe(16)
  })

  it('replaces an unknown choice by the default', () => {
    expect(toAllowedValue(TRACK_PARAMETERS.delayDivision, '1/3')).toBe('1/4')
    expect(toAllowedValue(TRACK_PARAMETERS.swingDivision, 12)).toBe(8)
  })

  it('keeps saved values and fills in the rest', () => {
    expect(toTrackParameters({ pitch: 5 })).toEqual({ ...toTrackParameters(), pitch: 5 })
  })

  it('makes make-up gain 0 to 24 dB, off by default', () => {
    expect(COMPRESSION_PARAMETERS.makeup).toMatchObject({
      label: 'MAKEUP',
      default: 0,
      min: 0,
      max: 24,
      step: 0.1,
      unit: 'dB',
    })
  })

  it('loads a saved compression without make-up gain as 0 dB', () => {
    expect(toCompression({ threshold: -40, ratio: 9 })).toMatchObject({ threshold: -40, makeup: 0 })
  })
})

describe('Bitcrusher worklet', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('declares the same limits and defaults as the sound parameters', async () => {
    type Descriptor = { name: string; defaultValue: number; minValue: number; maxValue: number }
    let descriptors: Descriptor[] = []
    vi.stubGlobal('AudioWorkletProcessor', class {})
    vi.stubGlobal(
      'registerProcessor',
      (_name: string, processor: { parameterDescriptors: Descriptor[] }) => {
        descriptors = processor.parameterDescriptors
      },
    )
    await import('@/audio/Bitcrusher.ts')

    const limits = (parameter: RangeParameter) => ({
      defaultValue: parameter.default,
      minValue: parameter.min,
      maxValue: parameter.max,
    })
    expect(descriptors).toMatchObject([
      { name: 'bitDepth', ...limits(TRACK_PARAMETERS.bitDepth) },
      { name: 'sampleRateReduction', ...limits(TRACK_PARAMETERS.sampleRateReduction) },
    ])
  })
})
