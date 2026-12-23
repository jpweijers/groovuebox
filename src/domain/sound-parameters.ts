import { TIME_DIVISIONS } from '@/domain/time-division.interface.ts'

/** A sound parameter you can set anywhere between two limits. */
export interface RangeParameter {
  kind: 'range'
  label: string
  default: number
  min: number
  max: number
  step: number
  /** How the range is spread over a knob. Logarithmic needs a `min` above 0. */
  scale?: 'linear' | 'log'
  unit?: string
}

/** A sound parameter you pick from a fixed list. */
interface ChoiceParameter<Choice extends string | number = string | number> {
  kind: 'choice'
  label: string
  default: Choice
  choices: readonly Choice[]
}

export type SoundParameter = RangeParameter | ChoiceParameter

function range(parameter: Omit<RangeParameter, 'kind'>): RangeParameter {
  return { kind: 'range', ...parameter }
}

function choice<const Choice extends string | number>(
  parameter: Omit<ChoiceParameter<Choice>, 'kind'>,
): ChoiceParameter<Choice> {
  return { kind: 'choice', ...parameter }
}

export const TRACK_PARAMETERS = {
  volume: range({ label: 'VOL', default: 1, min: 0, max: 1, step: 0.01 }),
  pan: range({ label: 'PAN', default: 0, min: -1, max: 1, step: 0.01 }),
  reverb: range({ label: 'REVERB', default: 0, min: 0, max: 1, step: 0.01 }),

  pitch: range({ label: 'PITCH', default: 0, min: -12, max: 12, step: 1 }),
  filter: range({
    label: 'FILTER',
    default: 20_000,
    min: 20,
    max: 20_000,
    step: 1,
    scale: 'log',
  }),
  // The minimum is short enough to sound immediate, and long enough not to click
  attack: range({ label: 'ATTACK', default: 2, min: 2, max: 500, step: 1 }),
  hold: range({ label: 'HOLD', default: 0, min: 0, max: 2_000, step: 1 }),
  // At its maximum, samples ring out in full
  decay: range({ label: 'DECAY', default: 2_000, min: 0, max: 2_000, step: 1 }),
  distortion: range({ label: 'DRIVE', default: 0, min: 0, max: 1, step: 0.01 }),

  delay: range({ label: 'DELAY', default: 0, min: 0, max: 1, step: 0.01 }),
  // Stays below 1 so that echoes always fade out
  delayFeedback: range({ label: 'FEEDBACK', default: 0.35, min: 0, max: 0.95, step: 0.01 }),
  delayDivision: choice({ label: 'TIME', default: '1/4', choices: TIME_DIVISIONS }),

  bitDepth: range({ label: 'BIT DEPTH', default: 16, min: 1, max: 16, step: 1 }),
  sampleRateReduction: range({ label: 'RATE', default: 1, min: 1, max: 32, step: 1 }),

  swing: range({ label: 'SWING', default: 50, min: 25, max: 75, step: 1 }),
  swingDivision: choice({ label: 'SWING D', default: 8, choices: [8, 16] }),
  offset: range({ label: 'OFFSET', default: 0, min: -100, max: 100, step: 1 }),
  // The steps play once in this many bars, so that a sample longer than a bar can play to its end
  bars: choice({ label: 'BARS', default: 1, choices: [1, 2, 4, 8, 16] }),
}

export const COMPRESSION_PARAMETERS = {
  threshold: range({ label: 'THRESHOLD', default: -18, min: -60, max: 0, step: 0.1, unit: 'dB' }),
  ratio: range({ label: 'RATIO', default: 2, min: 1, max: 20, step: 1, unit: 'x' }),
  // Has no knob: a groove keeps the value of its save or preset
  attack: range({ label: 'ATTACK', default: 0.01, min: 0, max: 1, step: 0.01, unit: 's' }),
  release: range({ label: 'RELEASE', default: 0.25, min: 0, max: 1, step: 0.01, unit: 's' }),
  // Not a parameter of the browser's compressor: the engine adds it behind the compressor
  makeup: range({ label: 'MAKEUP', default: 0, min: 0, max: 24, step: 0.1, unit: 'dB' }),
}

/** The effects on the whole mix, apart from the compressor. */
export const MASTER_PARAMETERS = {
  // Left of the middle takes away the highs, right of it the lows
  djFilter: range({ label: 'DJ FILTER', default: 0, min: -1, max: 1, step: 0.01 }),
  crackle: range({ label: 'CRACKLE', default: 0, min: 0, max: 1, step: 0.01 }),
  wobble: range({ label: 'WOBBLE', default: 0, min: 0, max: 1, step: 0.01 }),
  // How far everything but the kick dips on every kick
  pump: range({ label: 'PUMP', default: 0, min: 0, max: 1, step: 0.01 }),
}

type ValueOf<Parameter> = Parameter extends ChoiceParameter<infer Choice> ? Choice : number
type ValuesOf<Parameters> = { [Name in keyof Parameters]: ValueOf<Parameters[Name]> }

export type TrackParameters = ValuesOf<typeof TRACK_PARAMETERS>
export type TrackParameterName = keyof TrackParameters

export type Compression = ValuesOf<typeof COMPRESSION_PARAMETERS>
export type CompressionParameterName = keyof Compression

export type Master = ValuesOf<typeof MASTER_PARAMETERS>
export type MasterParameterName = keyof Master

/**
 * The value as shown on the display. A range always shows as many decimals as its step has, so
 * the text keeps its length while a knob turns: 0.50, 0.51.
 */
export function formatValue(parameter: SoundParameter, value: number | string): string {
  if (parameter.kind === 'choice') return String(value)

  const decimals = String(parameter.step).split('.')[1]?.length ?? 0
  return `${Number(value).toFixed(decimals)}${parameter.unit ?? ''}`
}

/** Returns the value if it is allowed, the nearest limit if it is out of range, or else the default. */
export function toAllowedValue<Parameter extends SoundParameter>(
  parameter: Parameter,
  value: unknown,
): ValueOf<Parameter>
export function toAllowedValue(parameter: SoundParameter, value: unknown): string | number {
  if (parameter.kind === 'choice') {
    return parameter.choices.find((allowed) => allowed === value) ?? parameter.default
  }

  if (typeof value !== 'number' || Number.isNaN(value)) return parameter.default

  return Math.min(parameter.max, Math.max(parameter.min, value))
}

/** Completes a possibly outdated or partial set of values. Without values, returns the defaults. */
export function toTrackParameters(values: Partial<TrackParameters> = {}): TrackParameters {
  return toAllowedValues(TRACK_PARAMETERS, values)
}

export function toCompression(values: Partial<Compression> = {}): Compression {
  return toAllowedValues(COMPRESSION_PARAMETERS, values)
}

export function toMaster(values: Partial<Master> = {}): Master {
  return toAllowedValues(MASTER_PARAMETERS, values)
}

function toAllowedValues<Parameters extends Record<string, SoundParameter>>(
  parameters: Parameters,
  values: Partial<Record<keyof Parameters, unknown>>,
): ValuesOf<Parameters> {
  return Object.fromEntries(
    Object.entries(parameters).map(([name, parameter]) => [
      name,
      toAllowedValue(parameter, values[name]),
    ]),
  ) as ValuesOf<Parameters>
}
