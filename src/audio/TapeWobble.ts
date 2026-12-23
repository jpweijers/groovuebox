import { GLIDE_SETTLE_SECONDS, glide } from '@/audio/TrackChannel.ts'

/** How far the pitch drifts at full, as a share of the frequency. */
const SLOW = { hz: 0.5, bend: 0.01 }
const FAST = { hz: 6, bend: 0.0015 }
/** The delay at full that the oscillators move around. More than both depths together, 3.2 ms. */
const BASE_DELAY_SECONDS = 0.004
/** Room for the base and both depths. */
const MAX_DELAY_SECONDS = 0.01

/** An oscillator that moves the delay time, and how far it does. */
interface Drift {
  oscillator: OscillatorNode
  depth: GainNode
  /** The depth at full, in seconds. */
  maxDepth: number
}

interface Nodes {
  delay: DelayNode
  drifts: Drift[]
}

/**
 * The slow drift in pitch of a worn tape: a delay whose time keeps moving. The base delay and both
 * depths scale with the knob, so at 0 the delay is 0 ms. There the sound goes around it.
 */
export class TapeWobble {
  /** Only there while the wobble is in the path. Made anew each time, as a stopped oscillator can't restart. */
  private nodes: Nodes | null = null
  private value = 0
  /** Pending while the knob is back at 0 but the delay is still gliding there. */
  private bypassTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly context: AudioContext,
    private readonly input: AudioNode,
    private readonly output: AudioNode,
  ) {
    input.connect(output)
  }

  /** From 0, no wobble, to 1. */
  set(value: number): void {
    if (value === this.value) return
    this.value = value
    clearTimeout(this.bypassTimer)

    // Without nodes the value was 0, so it isn't now
    const nodes = (this.nodes ??= this.wireIn())
    const now = this.context.currentTime
    // All at the same pace, so that on the way the depths stay below the base delay too
    glide(nodes.delay.delayTime, value * BASE_DELAY_SECONDS, now)
    for (const { depth, maxDepth } of nodes.drifts) glide(depth.gain, value * maxDepth, now)

    if (value === 0) {
      this.bypassTimer = setTimeout(() => this.bypass(nodes), GLIDE_SETTLE_SECONDS * 1000)
    }
  }

  /** Puts the delay in the path, still at 0 ms. */
  private wireIn(): Nodes {
    const delay = this.context.createDelay(MAX_DELAY_SECONDS)
    const drifts = [SLOW, FAST].map(({ hz, bend }) => {
      const oscillator = this.context.createOscillator()
      oscillator.frequency.value = hz
      const depth = this.context.createGain()
      depth.gain.value = 0

      oscillator.connect(depth)
      depth.connect(delay.delayTime)
      oscillator.start()

      // The pitch bends by how fast the delay time changes
      return { oscillator, depth, maxDepth: bend / (2 * Math.PI * hz) }
    })

    this.input.disconnect()
    this.input.connect(delay)
    delay.connect(this.output)

    return { delay, drifts }
  }

  private bypass({ delay, drifts }: Nodes): void {
    this.input.disconnect()
    delay.disconnect()
    for (const { oscillator, depth } of drifts) {
      oscillator.stop()
      oscillator.disconnect()
      depth.disconnect()
    }
    this.input.connect(this.output)
    this.nodes = null
  }
}
