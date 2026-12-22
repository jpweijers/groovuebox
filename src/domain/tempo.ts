export const TEMPO = { default: 90, min: 40, max: 240 } as const

/** The nearest whole tempo within the limits. */
export function toAllowedTempo(bpm: number): number {
  return Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(bpm)))
}
