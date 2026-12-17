import { TRACK_PARAMETERS } from '@/domain/sound-parameters.ts'
import { ATTACK_SECONDS, FILTER_Q, createDistortionCurve } from '@/audio/TrackChannel.ts'

export const BAR_COUNT = 254

/** The decoded audio of a sample, as far as the waveform needs it. */
export interface WaveformSample {
  channels: readonly Float32Array[]
  sampleRate: number
}

/** The track settings that reshape the waveform. */
export interface WaveformSettings {
  volume: number
  pitch: number
  decay: number
  distortion: number
  filter: number
  bitDepth: number
  sampleRateReduction: number
}

/** Where the envelope ends up when a hit has decayed. Same as the channel's. */
const DECAY_FLOOR = 0.0001

/** When the decay has silenced a hit. Never, at the maximum: samples then ring out in full. */
function decaySeconds(decay: number): number {
  return decay < TRACK_PARAMETERS.decay.max
    ? Math.max(decay / 1000, ATTACK_SECONDS + 0.001)
    : Infinity
}

/** How long a hit of the sample is heard, in seconds: until the sample or its decay ends. */
export function hitSeconds(
  { channels, sampleRate }: WaveformSample,
  { pitch, decay }: Pick<WaveformSettings, 'pitch' | 'decay'>,
): number {
  const sampleSeconds = (channels[0]?.length ?? 0) / sampleRate / Math.pow(2, pitch / 12)
  return Math.min(sampleSeconds, decaySeconds(decay))
}

/** How long the display's width lasts in seconds: the whole sample at normal pitch. */
export function displaySeconds({ channels, sampleRate }: WaveformSample): number {
  return (channels[0]?.length ?? 0) / sampleRate
}

/**
 * The bar heights (0 to 1, where 1 is full scale) of one hit of a sample.
 * The width is the whole sample at normal pitch. A bar is the highest peak in its slice of time.
 */
export function computeWaveform(sample: WaveformSample, settings: WaveformSettings): number[] {
  const bars = Array.from({ length: BAR_COUNT }, () => 0)
  const { channels, sampleRate } = sample
  const length = channels[0]?.length ?? 0
  if (length === 0) return bars

  const duration = length / sampleRate
  const rate = Math.pow(2, settings.pitch / 12)
  const decayEnd = decaySeconds(settings.decay)

  const curve = settings.distortion > 0 ? createDistortionCurve(settings.distortion) : null
  const levels = 2 ** (settings.bitDepth - 1)
  const reduction = Math.max(1, Math.round(settings.sampleRateReduction))

  // The signal as it leaves the channel's effects, one value per frame of the sample
  const signal = new Float32Array(length)
  const times = new Float32Array(length)
  let count = 0
  let heldGroup = -1
  let held = 0

  for (let frame = 0; frame < length; frame++) {
    // When this frame of the sample is heard
    const time = frame / sampleRate / rate
    if (time >= decayEnd) break

    let sum = 0
    for (const channel of channels) sum += channel[frame] ?? 0
    const decayed = (sum / channels.length) * envelope(time, decayEnd)

    // Crusher: holds one value for `reduction` output frames, rounded to the bit depth
    const group = Math.floor(frame / rate / reduction)
    if (group !== heldGroup) {
      heldGroup = group
      held = Math.round(Math.min(1, Math.max(-1, decayed)) * levels) / levels
    }

    signal[count] = curve ? shape(curve, held) : held
    times[count] = time
    count++
  }

  lowpass(signal, count, settings.filter, sampleRate * rate)

  for (let i = 0; i < count; i++) {
    const bar = Math.floor(((times[i] ?? 0) / duration) * BAR_COUNT)
    if (bar >= BAR_COUNT) break

    const height = Math.abs(signal[i] ?? 0) * settings.volume
    if (height > (bars[bar] ?? 0)) bars[bar] = height
  }

  return bars
}

/** The gain of the hit's envelope: a short attack, then an exponential decay. */
function envelope(time: number, decayEnd: number): number {
  if (time < ATTACK_SECONDS) return time / ATTACK_SECONDS
  if (decayEnd === Infinity) return 1

  const progress = (time - ATTACK_SECONDS) / (decayEnd - ATTACK_SECONDS)
  return Math.pow(DECAY_FLOOR, progress)
}

/** What a waveshaper does with a value: the curve, read in between its points. */
function shape(curve: Float32Array, value: number): number {
  const position = ((Math.min(1, Math.max(-1, value)) + 1) / 2) * (curve.length - 1)
  const index = Math.min(curve.length - 2, Math.floor(position))
  const fraction = position - index
  return (curve[index] ?? 0) * (1 - fraction) + (curve[index + 1] ?? 0) * fraction
}

/**
 * A lowpass filter over the signal, in place: the same biquad a Web Audio filter is, with the
 * channel's Q. `rate` is how many frames of the signal go by in a second of sound.
 */
function lowpass(signal: Float32Array, count: number, cutoff: number, rate: number): void {
  const frequency = Math.min(rate / 2, cutoff)
  // Nothing to filter out below the top of what the signal can hold
  if (frequency >= rate / 2) return

  const q = 10 ** (FILTER_Q / 20)
  const omega = (2 * Math.PI * frequency) / rate
  const alpha = Math.sin(omega) / (2 * q)
  const cos = Math.cos(omega)

  const a0 = 1 + alpha
  const b0 = (1 - cos) / 2 / a0
  const b1 = (1 - cos) / a0
  const b2 = b0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0

  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0

  for (let i = 0; i < count; i++) {
    const x = signal[i] ?? 0
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    signal[i] = y
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
  }
}
