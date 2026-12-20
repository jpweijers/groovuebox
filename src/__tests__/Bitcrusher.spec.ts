import { afterEach, describe, expect, it, vi } from 'vitest'
import { TRACK_PARAMETERS, type RangeParameter } from '@/domain/sound-parameters.ts'

type Descriptor = { name: string; defaultValue: number; minValue: number; maxValue: number }

interface Processor {
  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean
}

/** Loads the worklet the way a browser does: it registers its processor class. */
async function loadBitcrusher() {
  let registered!: { parameterDescriptors: Descriptor[]; new (): Processor }
  vi.stubGlobal(
    'AudioWorkletProcessor',
    class {
      readonly port = {}
    },
  )
  vi.stubGlobal('registerProcessor', (_name: string, processor: typeof registered) => {
    registered = processor
  })
  vi.resetModules()
  await import('@/audio/Bitcrusher.ts')

  return { descriptors: registered.parameterDescriptors, processor: new registered() }
}

afterEach(() => vi.unstubAllGlobals())

describe('Bitcrusher worklet', () => {
  it('declares the same limits and defaults as the sound parameters', async () => {
    const { descriptors } = await loadBitcrusher()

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

  it('returns true without writing when nothing is connected to its input', async () => {
    const { processor } = await loadBitcrusher()
    // No hit is connected: the input has no channels, and the browser gives silent outputs
    const outputs = [new Float32Array(128).fill(7), new Float32Array(128).fill(7)]
    const parameters = {
      bitDepth: new Float32Array([4]),
      sampleRateReduction: new Float32Array([2]),
    }

    expect(processor.process([[]], [outputs], parameters)).toBe(true)

    for (const output of outputs) expect(output.every((sample) => sample === 7)).toBe(true)
  })

  it('still crushes what is connected to its input', async () => {
    const { processor } = await loadBitcrusher()
    const input = new Float32Array(128).fill(0.3)
    const output = new Float32Array(128)
    const parameters = {
      bitDepth: new Float32Array([2]),
      sampleRateReduction: new Float32Array([1]),
    }

    expect(processor.process([[input]], [[output]], parameters)).toBe(true)

    // 2 bits: 2 levels each way, so 0.3 is held at 0.5
    expect(output.every((sample) => sample === 0.5)).toBe(true)
  })
})
