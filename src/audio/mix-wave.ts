import type { MixSamples } from '@/audio/AudioEngine.ts'
import { toDb, toLinear } from '@/audio/compression.ts'

/** How many columns the wave has: together 2 seconds. */
export const COLUMN_COUNT = 200

const COLUMNS_PER_SECOND = 100

/** Anything below this is silence: -60 dB. */
const SILENCE = toLinear(-60)

/** 10 ms of the mix. */
export interface MixColumn {
  /** The highest peak before the compressor, where 1 is full scale. */
  before: number
  /** The highest peak after the compressor, with make-up gain. */
  after: number
  /** How much the compressor turns the sound down, without make-up gain. 0 or lower. */
  reductionDb: number
}

export interface MixWave {
  /** From old to new, at most `COLUMN_COUNT`. */
  columns: readonly MixColumn[]
  /** The number of the next column, counted from audio time 0. Null before the first measurement. */
  next: number | null
}

export const EMPTY_MIX_WAVE: MixWave = { columns: [], next: null }

const SILENT_COLUMN: MixColumn = { before: 0, after: 0, reductionDb: 0 }

/**
 * Adds the columns that were completed since the last measurement.
 * Measurements may overlap. Time between them that was not measured counts as silence.
 */
export function addMix(wave: MixWave, mix: MixSamples, makeupDb: number): MixWave {
  const { before, after, sampleRate, time } = mix
  const columnSamples = sampleRate / COLUMNS_PER_SECOND

  // Positions are counted in samples from audio time 0
  const end = Math.round(time * sampleRate)
  const start = end - before.length
  const next = Math.floor(end / columnSamples)
  const first = wave.next ?? Math.max(0, Math.ceil(start / columnSamples))
  if (next <= first) return { ...wave, next: first }

  const added: MixColumn[] = []
  for (let column = Math.max(first, next - COLUMN_COUNT); column < next; column++) {
    const from = Math.max(0, Math.ceil(column * columnSamples) - start)
    const to = Math.ceil((column + 1) * columnSamples) - start
    added.push(
      to > 0 ? toColumn(peak(before, from, to), peak(after, from, to), makeupDb) : SILENT_COLUMN,
    )
  }

  return { columns: [...wave.columns, ...added].slice(-COLUMN_COUNT), next }
}

/** Whether the full 2 seconds hold no sound. */
export function isSilent({ columns }: MixWave): boolean {
  return (
    columns.length === COLUMN_COUNT &&
    columns.every(({ before, after }) => before < SILENCE && after < SILENCE)
  )
}

/** How deep the reduction line can go: the bottom of the picture. */
const DEEPEST_REDUCTION_DB = -24

/**
 * The wave as a picture of always `COLUMN_COUNT` columns, with everything from 0 to 1.
 * Time that is not there yet is silent, on the left. What doesn't fit is cut off.
 */
export function toMixPicture(columns: MixWave['columns']) {
  const missing = Array.from({ length: COLUMN_COUNT - columns.length }, () => SILENT_COLUMN)

  return [...missing, ...columns].map(({ before, after, reductionDb }) => ({
    before: Math.min(1, before),
    after: Math.min(1, after),
    reduction: Math.min(1, Math.abs(reductionDb / DEEPEST_REDUCTION_DB)),
  }))
}

function toColumn(before: number, after: number, makeupDb: number): MixColumn {
  const reductionDb = before < SILENCE ? 0 : Math.min(0, toDb(after / before) - makeupDb)
  return { before, after, reductionDb }
}

function peak(samples: Float32Array, from: number, to: number): number {
  let highest = 0
  for (let i = from; i < to; i++) highest = Math.max(highest, Math.abs(samples[i] ?? 0))
  return highest
}
