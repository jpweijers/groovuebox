export const CRACKLE_SECONDS = 8

/** The surface noise under the clicks, about its average level, where 1 is full scale. */
const NOISE_LEVEL = 0.01
/** How much of the end is run through the noise filter first, so that it starts as it ends. */
const WARM_UP_SAMPLES = 8_192

/** A kind of click. Every click gets a random value between the two of each pair. */
interface Clicks {
  perSecond: number
  /** Before the smoothing, which takes a good part off the dull ones. */
  level: [number, number]
  /** How much rarer loud ones are than soft ones: 1 is just as many. */
  rarity: number
  decaySeconds: [number, number]
  /** From dull, near 0, to 1, which keeps all the highs. */
  brightness: [number, number]
}

/** The constant fine crackle: many tiny ticks, most of them barely there. */
const TICKS: Clicks = {
  perSecond: 45,
  level: [0.03, 0.55],
  rarity: 5,
  decaySeconds: [0.00005, 0.0003],
  brightness: [0.4, 0.9],
}

/** Dust and scratches: now and then, louder, longer and duller. */
const POPS: Clicks = {
  perSecond: 1.5,
  level: [0.5, 1.6],
  rarity: 2,
  decaySeconds: [0.0004, 0.0015],
  brightness: [0.2, 0.45],
}

/**
 * Makes a loop of vinyl crackle: warm surface noise, fine ticks and a pop now and then. Everything
 * near the end carries on at the start, so the loop has no seam. `random` gives numbers from 0 to
 * 1, like `Math.random`.
 */
export function createCrackle(sampleRate: number, random: () => number): Float32Array<ArrayBuffer> {
  const samples = createSurfaceNoise(sampleRate * CRACKLE_SECONDS, random)
  for (const clicks of [TICKS, POPS]) addClicks(samples, sampleRate, clicks, random)

  // Clicks can overlap
  return samples.map((sample) => Math.max(-1, Math.min(1, sample)))
}

/** Pink noise: softer towards the highs, unlike the hiss of white noise. */
function createSurfaceNoise(length: number, random: () => number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(length).map(() => random() * 2 - 1)

  // Paul Kellet's filter: three lowpasses that together fall by 3 dB per octave
  let low = 0
  let middle = 0
  let high = 0
  const toPink = (white: number) => {
    low = 0.99765 * low + 0.099046 * white
    middle = 0.963 * middle + 0.2965164 * white
    high = 0.57 * high + 1.0526913 * white
    return low + middle + high + 0.1848 * white
  }

  samples.subarray(-WARM_UP_SAMPLES).forEach(toPink)
  return samples.map((white) => toPink(white) * NOISE_LEVEL * 0.5)
}

function addClicks(
  samples: Float32Array,
  sampleRate: number,
  { perSecond, level, rarity, decaySeconds, brightness }: Clicks,
  random: () => number,
): void {
  const between = ([min, max]: [number, number], position = random()) =>
    min + (max - min) * position

  for (let click = 0; click < perSecond * CRACKLE_SECONDS; click++) {
    const start = Math.floor(random() * samples.length)
    const polarity = random() < 0.5 ? -1 : 1
    const peak = polarity * between(level, random() ** rarity)
    const decay = between(decaySeconds) * sampleRate
    const smoothing = between(brightness)

    // A burst of noise that dies away at once: a tone would make it a blip
    let sample = 0
    for (let offset = 0; offset < 8 * decay; offset++) {
      const burst = offset === 0 ? 1 : (random() * 2 - 1) * Math.exp(-offset / decay)
      sample += smoothing * (burst - sample)
      const index = (start + offset) % samples.length
      samples[index] = samples[index]! + peak * sample
    }
  }
}
