import { FILTER_Q, GLIDE_SETTLE_SECONDS, glide } from '@/audio/TrackChannel.ts'

/** The cutoffs with the knob at its end: the lowpass to the left, the highpass to the right. */
const LOWEST_LOWPASS_HZ = 100
const HIGHEST_HIGHPASS_HZ = 5_000
/** Where each filter passes everything, so that it stays there on the other one's side. */
const OPEN_LOWPASS_HZ = 20_000
const OPEN_HIGHPASS_HZ = 20

interface Filters {
  lowpass: BiquadFilterNode
  highpass: BiquadFilterNode
}

/**
 * The DJ filter on the whole mix: a lowpass and a highpass in series. Not one filter that changes
 * type, which would click when the knob crosses the middle. At 0 the mix goes around them.
 */
export class DjFilter {
  /** Made when the knob first leaves the middle. */
  private filters: Filters | null = null
  private value = 0
  private filtering = false
  /** Pending while the knob is back at 0 but the filters are still gliding open. */
  private bypassTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly context: AudioContext,
    private readonly input: AudioNode,
    private readonly outputs: AudioNode[],
  ) {
    this.route([input])
  }

  /** From -1, only the lows, through 0, everything, to 1, only the highs. */
  set(value: number): void {
    if (value === this.value) return
    this.value = value
    clearTimeout(this.bypassTimer)

    // Wired in while still open, and then moved: that can't be heard
    if (value !== 0) this.wireIn()
    // Without filters the value is still 0, so they are there by now
    const { lowpass, highpass } = this.filters!
    const lowpassHz = OPEN_LOWPASS_HZ * (LOWEST_LOWPASS_HZ / OPEN_LOWPASS_HZ) ** Math.max(0, -value)
    const highpassHz =
      OPEN_HIGHPASS_HZ * (HIGHEST_HIGHPASS_HZ / OPEN_HIGHPASS_HZ) ** Math.max(0, value)
    glide(lowpass.frequency, this.limit(lowpassHz), this.context.currentTime)
    glide(highpass.frequency, this.limit(highpassHz), this.context.currentTime)

    if (value === 0) {
      this.bypassTimer = setTimeout(() => this.bypass(), GLIDE_SETTLE_SECONDS * 1000)
    }
  }

  /** Only when the filters aren't in the path yet: rewiring the whole mix on every turn could be heard. */
  private wireIn(): void {
    if (this.filtering) return
    this.filtering = true

    this.filters ??= {
      lowpass: this.createFilter('lowpass', OPEN_LOWPASS_HZ),
      highpass: this.createFilter('highpass', OPEN_HIGHPASS_HZ),
    }
    this.route([this.input, this.filters.lowpass, this.filters.highpass])
  }

  private bypass(): void {
    this.filtering = false
    this.route([this.input])
  }

  private createFilter(type: BiquadFilterType, frequency: number): BiquadFilterNode {
    const filter = this.context.createBiquadFilter()
    filter.type = type
    filter.frequency.value = this.limit(frequency)
    filter.Q.value = FILTER_Q
    return filter
  }

  /** Connects `chain` in series, and its end to the outputs. */
  private route(chain: AudioNode[]): void {
    // Each of these has one place to go, so they can be disconnected entirely
    this.input.disconnect()
    this.filters?.lowpass.disconnect()
    this.filters?.highpass.disconnect()

    for (let i = 1; i < chain.length; i++) chain[i - 1]!.connect(chain[i]!)
    for (const output of this.outputs) chain[chain.length - 1]!.connect(output)
  }

  private limit(frequency: number): number {
    return Math.min(this.context.sampleRate / 2, frequency)
  }
}
