import { describe, expect, it } from 'vitest'
import {
  COMPRESSION_PARAMETERS,
  TRACK_PARAMETERS,
  toAllowedValue,
  toCompression,
  toTrackParameters,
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

  it('makes ATTACK 2 to 500 ms and HOLD 0 to 2000 ms, both at their minimum by default', () => {
    expect(TRACK_PARAMETERS.attack).toMatchObject({
      label: 'ATTACK',
      default: 2,
      min: 2,
      max: 500,
      step: 1,
    })
    expect(TRACK_PARAMETERS.hold).toMatchObject({
      label: 'HOLD',
      default: 0,
      min: 0,
      max: 2_000,
      step: 1,
    })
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
