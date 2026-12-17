/** The compressor's knee width in dB. The browser's default, set explicitly so sound and curve agree. */
export const KNEE_DB = 30

/** The range of both axes of the curve, in dB. */
const MIN_DB = -60

/** How many points the curve has: one per dB from -60 to 0. */
const POINT_COUNT = 61

const toLinear = (db: number) => 10 ** (db / 20)
const toDb = (linear: number) => 20 * Math.log10(linear)

/** The soft knee: follows the input up to the threshold, then bends over exponentially. */
function kneeCurve(x: number, k: number, threshold: number): number {
  if (x < threshold) return x
  return threshold + (1 - Math.exp(-k * (x - threshold))) / k
}

/** The slope in dB of the knee curve at `x`. */
function kneeSlope(x: number, k: number, threshold: number): number {
  return (x * Math.exp(-k * (x - threshold))) / kneeCurve(x, k, threshold)
}

/** Finds the knee steepness `k` for which the slope at the end of the knee is `slope`. */
function findK(threshold: number, kneeEnd: number, slope: number): number {
  let low = 1e-4
  let high = 1e4
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(low * high)
    // A larger k bends the knee harder, so the slope at its end drops
    if (kneeSlope(kneeEnd, mid, threshold) > slope) low = mid
    else high = mid
  }
  return Math.sqrt(low * high)
}

/**
 * The compression curve as the browser's compressor draws it, with automatic make-up gain.
 * Points run from the lowest to the highest input level. Both axes go from 0 (-60 dB) to 1 (0 dB).
 */
export function compressionCurve(thresholdDb: number, ratio: number): { x: number; y: number }[] {
  const threshold = toLinear(thresholdDb)
  const kneeEnd = toLinear(thresholdDb + KNEE_DB)
  const slope = 1 / ratio
  const k = findK(threshold, kneeEnd, slope)
  const kneeEndDb = toDb(kneeCurve(kneeEnd, k, threshold))

  // The output before make-up gain
  const saturate = (x: number): number => {
    if (x < threshold) return x
    if (x < kneeEnd) return kneeCurve(x, k, threshold)
    return toLinear(kneeEndDb + slope * (toDb(x) - (thresholdDb + KNEE_DB)))
  }

  const makeup = (1 / saturate(1)) ** 0.6

  return Array.from({ length: POINT_COUNT }, (_, i) => {
    const x = i / (POINT_COUNT - 1)
    const outputDb = toDb(saturate(toLinear(MIN_DB + x * -MIN_DB)) * makeup)
    return { x, y: Math.min(1, Math.max(0, (outputDb - MIN_DB) / -MIN_DB)) }
  })
}
