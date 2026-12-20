import { TRACK_PARAMETERS } from '@/domain/sound-parameters.ts'

type AudioWorkletInputs = Float32Array[][]
type AudioWorkletOutputs = Float32Array[][]
type AudioWorkletParameters = Record<string, Float32Array>

declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort
}

declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void

class Bitcrusher extends AudioWorkletProcessor {
  static readonly parameterDescriptors = [
    {
      name: 'bitDepth',
      defaultValue: TRACK_PARAMETERS.bitDepth.default,
      minValue: TRACK_PARAMETERS.bitDepth.min,
      maxValue: TRACK_PARAMETERS.bitDepth.max,
      automationRate: 'k-rate',
    },
    {
      name: 'sampleRateReduction',
      defaultValue: TRACK_PARAMETERS.sampleRateReduction.default,
      minValue: TRACK_PARAMETERS.sampleRateReduction.min,
      maxValue: TRACK_PARAMETERS.sampleRateReduction.max,
      automationRate: 'k-rate',
    },
  ] as const

  private phase = 0
  private readonly heldSamples: number[] = []
  private stopped = false

  constructor() {
    super()
    this.port.onmessage = () => {
      this.stopped = true
    }
  }

  process(
    inputs: AudioWorkletInputs,
    outputs: AudioWorkletOutputs,
    parameters: AudioWorkletParameters,
  ): boolean {
    // Lets the browser clean up this processor
    if (this.stopped) return false

    const input = inputs[0]
    const output = outputs[0]
    const firstOutputChannel = output?.[0]

    if (!input || !output || !firstOutputChannel) {
      return true
    }

    // Nothing is connected: the browser already gives silent outputs, so there is nothing to do
    if (input.length === 0) return true

    const bitDepth = Math.round(parameters.bitDepth?.[0] ?? TRACK_PARAMETERS.bitDepth.default)
    const reduction = Math.round(
      parameters.sampleRateReduction?.[0] ?? TRACK_PARAMETERS.sampleRateReduction.default,
    )
    const levels = 2 ** (bitDepth - 1)

    for (let frame = 0; frame < firstOutputChannel.length; frame++) {
      for (let channel = 0; channel < output.length; channel++) {
        const outputChannel = output[channel]
        const inputChannel = input[channel] ?? input[0]

        if (!outputChannel) continue

        if (!inputChannel) {
          outputChannel[frame] = 0
          continue
        }

        if (this.phase === 0) {
          const sample = Math.min(1, Math.max(-1, inputChannel[frame] ?? 0))
          this.heldSamples[channel] = Math.round(sample * levels) / levels
        }

        outputChannel[frame] = this.heldSamples[channel] ?? 0
      }

      this.phase = (this.phase + 1) % reduction
    }

    return true
  }
}

registerProcessor('bitcrusher', Bitcrusher)
