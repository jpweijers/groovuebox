export const TEMPO = { min: 40, max: 240 } as const

/**
 * How many times as fast a hit plays at a tempo, compared to at the tempo of its preset.
 * A `presetTempo` of `null` is for a hit that ignores the tempo.
 */
export function tempoSpeed(presetTempo: number | null, tempo: number): number {
  return presetTempo === null ? 1 : tempo / presetTempo
}

/** The nearest whole tempo within the limits. */
export function toAllowedTempo(bpm: number): number {
  return Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(bpm)))
}
