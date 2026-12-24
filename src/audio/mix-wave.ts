import type { MixSamples } from '@/audio/AudioEngine.ts'
import { toDb, toLinear } from '@/audio/compression.ts'

/** How many columns are shown: together 2 seconds. */
export const COLUMN_COUNT = 200

const COLUMNS_PER_SECOND = 100

/** 1 second more than is shown: the highest output latency, for the columns that are not heard yet. */
const KEPT_COLUMNS = COLUMN_COUNT + COLUMNS_PER_SECOND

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
  /** From old to new, at most `KEPT_COLUMNS`. The newest may not be heard yet: see `heardColumns`. */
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
  for (let column = Math.max(first, next - KEPT_COLUMNS); column < next; column++) {
    const from = Math.max(0, Math.ceil(column * columnSamples) - start)
    const to = Math.ceil((column + 1) * columnSamples) - start
    added.push(
      to > 0 ? toColumn(peak(before, from, to), peak(after, from, to), makeupDb) : SILENT_COLUMN,
    )
  }

  return { columns: [...wave.columns, ...added].slice(-KEPT_COLUMNS), next }
}

/** The columns to show: the last 2 seconds that are heard, at an output latency of at most 1 second. */
export function heardColumns({ columns }: MixWave, latency: number): MixWave['columns'] {
  const end = Math.max(0, columns.length - heldBack(latency))
  return columns.slice(Math.max(0, end - COLUMN_COUNT), end)
}

/** Whether the full 2 seconds that are shown hold no sound, and neither do the columns held back. */
export function isSilent({ columns }: MixWave, latency: number): boolean {
  const count = COLUMN_COUNT + heldBack(latency)
  return (
    columns.length >= count &&
    columns.slice(-count).every(({ before, after }) => before < SILENCE && after < SILENCE)
  )
}

/** How many of the newest columns are not heard yet, or only partly. */
function heldBack(latency: number): number {
  return Math.ceil(latency * COLUMNS_PER_SECOND)
}

/** How deep the reduction line can go: the bottom of the picture. */
const DEEPEST_REDUCTION_DB = -24

/**
 * The three shapes of the mix picture as SVG points, for an SVG of 100 by 100 where y runs down:
 * the waves before and after the compressor around the middle (along the top and back along the
 * bottom), and the reduction line from the top. The `COLUMN_COUNT` columns run from x 0 to 100.
 * Levels are clipped at 1 and the reduction at `DEEPEST_REDUCTION_DB`. Time that is not there
 * yet is silent, on the left. What doesn't fit is cut off.
 */
export function toMixPoints(columns: MixWave['columns']) {
  const missing = Math.max(0, COLUMN_COUNT - columns.length)
  const skipped = Math.max(0, columns.length - COLUMN_COUNT)

  const beforeTop: string[] = []
  const beforeBottom: string[] = []
  const afterTop: string[] = []
  const afterBottom: string[] = []
  const reduction: string[] = []

  for (let index = 0; index < COLUMN_COUNT; index++) {
    const { before, after, reductionDb } =
      index < missing ? SILENT_COLUMN : columns[skipped + index - missing]!
    const x = (index / (COLUMN_COUNT - 1)) * 100
    const beforeHeight = Math.min(1, before) * 50
    const afterHeight = Math.min(1, after) * 50

    beforeTop.push(`${x},${50 - beforeHeight}`)
    beforeBottom.push(`${x},${50 + beforeHeight}`)
    afterTop.push(`${x},${50 - afterHeight}`)
    afterBottom.push(`${x},${50 + afterHeight}`)
    reduction.push(`${x},${Math.min(1, Math.abs(reductionDb / DEEPEST_REDUCTION_DB)) * 100}`)
  }

  return {
    before: [...beforeTop, ...beforeBottom.reverse()].join(' '),
    after: [...afterTop, ...afterBottom.reverse()].join(' '),
    reduction: reduction.join(' '),
  }
}

function toColumn(before: number, after: number, makeupDb: number): MixColumn {
  const reductionDb = before < SILENCE ? 0 : Math.min(0, toDb(after / before) - makeupDb)
  return { before, after, reductionDb }
}

function peak(samples: Float32Array, from: number, to: number): number {
  let highest = 0
  for (let i = from; i < to; i++) highest = Math.max(highest, Math.abs(samples[i]!))
  return highest
}
