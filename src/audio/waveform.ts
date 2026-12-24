import { TRACK_PARAMETERS } from '@/domain/sound-parameters.ts'
import { FILTER_Q, createDistortionCurve } from '@/audio/TrackChannel.ts'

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
  attack: number
  hold: number
  decay: number
  distortion: number
  filter: number
  bitDepth: number
  sampleRateReduction: number
}

/** Stand-ins for a long sample, for runs that must be quick. Left and right are mixed. */
export interface WaveformCopies {
  /** The lowest and highest value of each block, in the order they're heard. */
  values: Float32Array
  /** The frame of the sample each value comes from. */
  frames: Uint32Array
  blockSize: number
  /** Every frame, for the blocks that lie across two bars and for RATE. */
  mix: Float32Array
  /** The average of each block, at a lower sample rate. Unlike the peaks, it can be filtered. */
  averaged: Float32Array
  averagedBlockSize: number
  /** Room for the filtered signal, so that a run allocates nothing the size of the sample. */
  filtered: Float32Array
  sampleRate: number
}

/** Samples up to this long are quick enough to compute in full. */
const SHORT_SAMPLE_SECONDS = 1
/** Blocks in one bar's width. Enough for the envelope to hardly change within a block. */
const BLOCKS_PER_BAR = 32
/** The sample rate the averaged copy comes close to, without going below it. */
const AVERAGED_RATE = 6_000
/** The averaged copy is used for cutoffs below this part of its sample rate. */
const AVERAGED_CUTOFF = 0.5
/** From this many frames per held value, RATE is followed, at a cost of one step per value. */
const FOLLOWED_HOLD_FRAMES = 8
/** On the averaged copy, finer bit depths than this are rounded to it: too small to see. */
const TABLE_BITS = 13

/** Where the envelope ends up when a hit has decayed. Same as the channel's. */
const DECAY_FLOOR = 0.0001

/** When the stages of a hit's envelope end, in seconds from its start. */
interface Envelope {
  attackEnd: number
  holdEnd: number
  /** When the decay has silenced the hit. Never, at the maximum: samples then ring out in full. */
  decayEnd: number
}

/** The same stages as the channel's. */
function envelopeOf({
  attack,
  hold,
  decay,
}: Pick<WaveformSettings, 'attack' | 'hold' | 'decay'>): Envelope {
  const attackEnd = attack / 1000
  const holdEnd = attackEnd + hold / 1000
  const decayEnd =
    decay < TRACK_PARAMETERS.decay.max ? holdEnd + Math.max(decay / 1000, 0.001) : Infinity
  return { attackEnd, holdEnd, decayEnd }
}

/**
 * When a hit of the sample ends, whichever comes first: after `sampleSeconds` of its sample, counted
 * at the preset's tempo, or `envelopeSeconds` after it started, whatever the tempo.
 */
export function hitEnd(
  { channels, sampleRate }: WaveformSample,
  settings: Pick<WaveformSettings, 'pitch' | 'attack' | 'hold' | 'decay'>,
): { sampleSeconds: number; envelopeSeconds: number } {
  const rate = Math.pow(2, settings.pitch / 12)
  return {
    sampleSeconds: (channels[0]?.length ?? 0) / sampleRate / rate,
    envelopeSeconds: envelopeOf(settings).decayEnd,
  }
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
  const shaping = envelopeOf(settings)
  const { decayEnd } = shaping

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
    for (const channel of channels) sum += channel[frame]!
    const decayed = (sum / channels.length) * envelope(time, shaping)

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
    const bar = Math.floor((times[i]! / duration) * BAR_COUNT)
    if (bar >= BAR_COUNT) break

    const height = Math.abs(signal[i]!) * settings.volume
    if (height > bars[bar]!) bars[bar] = height
  }

  return bars
}

/** Makes the copies of a sample, once. None for a short sample. */
export function makeWaveformCopies({
  channels,
  sampleRate,
}: WaveformSample): WaveformCopies | null {
  const length = channels[0]?.length ?? 0
  if (length <= SHORT_SAMPLE_SECONDS * sampleRate) return null

  const mix = new Float32Array(length)
  for (let frame = 0; frame < length; frame++) {
    let sum = 0
    for (const channel of channels) sum += channel[frame]!
    mix[frame] = sum / channels.length
  }

  const blockSize = Math.max(1, Math.floor(length / (BAR_COUNT * BLOCKS_PER_BAR)))
  const count = Math.ceil(length / blockSize) * 2
  const values = new Float32Array(count)
  const frames = new Uint32Array(count)

  for (let block = 0; block * 2 < count; block++) {
    const start = block * blockSize
    const end = Math.min(length, start + blockSize)
    let low = start
    let high = start

    for (let frame = start + 1; frame < end; frame++) {
      if (mix[frame]! < mix[low]!) low = frame
      if (mix[frame]! > mix[high]!) high = frame
    }

    frames[block * 2] = Math.min(low, high)
    frames[block * 2 + 1] = Math.max(low, high)
    values[block * 2] = mix[Math.min(low, high)]!
    values[block * 2 + 1] = mix[Math.max(low, high)]!
  }

  const averagedBlockSize = Math.max(1, Math.floor(sampleRate / AVERAGED_RATE))
  const averaged = new Float32Array(Math.ceil(length / averagedBlockSize))
  for (let block = 0; block < averaged.length; block++) {
    const start = block * averagedBlockSize
    const end = Math.min(length, start + averagedBlockSize)
    let sum = 0
    for (let frame = start; frame < end; frame++) sum += mix[frame]!
    averaged[block] = sum / (end - start)
  }
  const filtered = new Float32Array(averaged.length)

  return { values, frames, blockSize, mix, averaged, averagedBlockSize, filtered, sampleRate }
}

/**
 * Nearly the bars of `computeWaveform`, from the copies, many times quicker. Low cutoffs come from
 * the averaged copy, everything else from the peaks, without the filter.
 */
export function computeApproximateWaveform(
  copies: WaveformCopies,
  settings: WaveformSettings,
): number[] {
  const { values, frames, blockSize, mix, averaged, averagedBlockSize, filtered } = copies
  const { sampleRate } = copies
  const bars = Array.from({ length: BAR_COUNT }, () => 0)
  const length = mix.length

  const duration = length / sampleRate
  const rate = Math.pow(2, settings.pitch / 12)
  const shaping = envelopeOf(settings)
  const { decayEnd } = shaping

  const curve = settings.distortion > 0 ? createDistortionCurve(settings.distortion) : null
  const levels = 2 ** (settings.bitDepth - 1)
  const reduction = Math.max(1, Math.round(settings.sampleRateReduction))

  const timeOf = (frame: number) => frame / sampleRate / rate
  const barOf = (time: number) => Math.floor((time / duration) * BAR_COUNT)

  // What the envelope, the crusher and the drive make of a value
  function effects(value: number, time: number): number {
    const decayed = value * envelope(time, shaping)
    const crushed = Math.round(Math.min(1, Math.max(-1, decayed)) * levels) / levels
    return curve ? shape(curve, crushed) : crushed
  }

  function raise(bar: number, value: number): void {
    const height = Math.abs(value) * settings.volume
    if (bar < BAR_COUNT && height > bars[bar]!) bars[bar] = height
  }

  function add(value: number, frame: number): void {
    const time = timeOf(frame)
    const bar = barOf(time)
    if (time >= decayEnd || bar >= BAR_COUNT) return

    const decayed = value * envelope(time, shaping)
    const crushed = Math.round(Math.min(1, Math.max(-1, decayed)) * levels) / levels
    const height = Math.abs(curve ? shape(curve, crushed) : crushed) * settings.volume
    if (height > bars[bar]!) bars[bar] = height
  }

  function addFiltered(): void {
    const step = averagedBlockSize / sampleRate / rate
    const firstTime = timeOf(0.5 * averagedBlockSize - 0.5)
    // Nothing past the display's width or the end of the decay is seen
    const end = Math.min(duration, decayEnd)
    const count = Math.min(averaged.length, Math.max(0, Math.ceil((end - firstTime) / step)))

    // Each setting in a pass of its own, and only when it's used: that's quicker than one loop
    const hold = reduction * rate
    if (reduction > 1 && hold >= averagedBlockSize) {
      // A value held for longer than a block is the frame the crusher took it from
      for (let group = 0, i = 0; i < count; group++) {
        const value = mix[Math.min(Math.ceil(group * hold), length - 1)]!
        const next = Math.min(count, Math.ceil(((group + 1) * hold) / averagedBlockSize - 0.5))
        for (; i < next; i++) filtered[i] = value
      }
    } else {
      filtered.set(averaged.subarray(0, count))
    }

    const { attackEnd, holdEnd } = shaping
    const attack = Math.min(count, Math.ceil((attackEnd - firstTime) / step))
    for (let i = 0; i < attack; i++) filtered[i]! *= envelope(firstTime + i * step, shaping)

    if (decayEnd !== Infinity) {
      // The decay takes off the same part each step, so it needs no power per value
      // The held values in between stay as they are
      const held = Math.max(attack, Math.min(count, Math.ceil((holdEnd - firstTime) / step)))
      const fade = envelope(holdEnd + step, shaping)
      let gain = envelope(firstTime + held * step, shaping)
      for (let i = held; i < count; i++) {
        filtered[i]! *= gain
        gain *= fade
      }
    }

    if (curve || settings.bitDepth < TABLE_BITS) {
      // What the crusher and the drive make of each step from -1 to 1
      const steps = 2 ** (Math.min(settings.bitDepth, TABLE_BITS) - 1)
      const table = new Float32Array(2 * steps + 1)
      for (let i = 0; i < table.length; i++) {
        const value = (i - steps) / steps
        table[i] = curve ? shape(curve, value) : value
      }

      const last = 2 * steps
      for (let i = 0; i < count; i++) {
        const index = (filtered[i]! * steps + steps + 0.5) | 0
        filtered[i] = table[index < 0 ? 0 : index > last ? last : index]!
      }
    }

    lowpass(filtered, count, settings.filter, (sampleRate / averagedBlockSize) * rate)

    let i = 0
    for (let bar = 0; bar < BAR_COUNT && i < count; bar++) {
      const next = Math.min(
        count,
        Math.ceil((((bar + 1) / BAR_COUNT) * duration - firstTime) / step),
      )
      let peak = 0
      for (; i < next; i++) {
        const height = Math.abs(filtered[i]!)
        if (height > peak) peak = height
      }
      bars[bar] = peak * settings.volume
    }
  }

  // The crusher's held values, each heard until the next one, which can be in the next bar
  function addHeld(hold: number): void {
    for (let group = 0; ; group++) {
      const first = Math.ceil(group * hold)
      const time = timeOf(first)
      if (first >= length || time >= decayEnd) return

      const value = effects(mix[first]!, time)
      const last = Math.min(length, Math.ceil((group + 1) * hold)) - 1
      raise(barOf(time), value)
      raise(barOf(timeOf(last)), value)
    }
  }

  function addPeaks(): void {
    for (let start = 0; start < length; start += blockSize) {
      const time = timeOf(start)
      const bar = barOf(time)
      if (time >= decayEnd || bar >= BAR_COUNT) return

      const end = Math.min(length, start + blockSize)
      if (bar === barOf(timeOf(end - 1))) {
        const low = (start / blockSize) * 2
        add(values[low]!, frames[low]!)
        add(values[low + 1]!, frames[low + 1]!)
      } else {
        // The block's peaks may belong to only one of its two bars
        for (let frame = start; frame < end; frame++) add(mix[frame]!, frame)
      }
    }
  }

  const averagedRate = (sampleRate / averagedBlockSize) * rate
  if (settings.filter < averagedRate * AVERAGED_CUTOFF) addFiltered()
  else if (reduction > 1 && reduction * rate >= FOLLOWED_HOLD_FRAMES) addHeld(reduction * rate)
  else addPeaks()

  return bars
}

/** The gain of the hit's envelope: up in the attack, then held, then an exponential decay. */
function envelope(time: number, { attackEnd, holdEnd, decayEnd }: Envelope): number {
  if (time < attackEnd) return time / attackEnd
  if (time <= holdEnd || decayEnd === Infinity) return 1

  const progress = (time - holdEnd) / (decayEnd - holdEnd)
  return Math.pow(DECAY_FLOOR, progress)
}

/** What a waveshaper does with a value: the curve, read in between its points. */
function shape(curve: Float32Array, value: number): number {
  const position = ((Math.min(1, Math.max(-1, value)) + 1) / 2) * (curve.length - 1)
  const index = Math.min(curve.length - 2, Math.floor(position))
  const fraction = position - index
  return curve[index]! * (1 - fraction) + curve[index + 1]! * fraction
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
    const x = signal[i]!
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    signal[i] = y
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
  }
}

/** Half as many bars, each the higher of two, for a display too narrow for all of them. */
export function halveBars(bars: number[]): number[] {
  return Array.from({ length: bars.length / 2 }, (_, index) =>
    Math.max(bars[index * 2]!, bars[index * 2 + 1]!),
  )
}
