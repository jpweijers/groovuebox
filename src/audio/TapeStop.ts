import { GLIDE_SETTLE_SECONDS, glide } from '@/audio/TrackChannel.ts'
import { TEMPO } from '@/domain/tempo.ts'

/** How long the tape takes to come to a standstill. */
const STOP_QUARTERS = 2
/** The last part of that, in which the sound fades out. */
const FADE_SHARE = 0.15
/** How finely the delay follows its curve. */
const CURVE_POINTS = 257
/** The sound opens this long before the moment at which it has to be back. */
const OPEN_SECONDS = 0.01

interface Nodes {
  delay: DelayNode
  /** Behind the delay: the tape that slows down. */
  tape: GainNode
  /** Around the delay: the groove as it played on, closed until the sound comes back. */
  back: GainNode
}

/**
 * TAPE: everything slows down and drops in pitch until it is silent, like a finger on a record.
 * A delay that keeps growing plays the sound ever slower. The groove plays on unheard, and comes
 * back around the delay, so that the curve never has to be cut short, which would click.
 */
export class TapeStop {
  /** Only there from a press until the sound is back. Made anew for every slow down. */
  private nodes: Nodes | null = null
  private held = false
  private playing = false
  /** When the sound starts to come back, or `null` while that isn't known. */
  private opensAt: number | null = null
  private wireOutTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly context: AudioContext,
    private readonly input: AudioNode,
    private readonly output: AudioNode,
  ) {
    input.connect(output)
  }

  /** Whether the button is held. Only a press during playback counts. */
  set(held: boolean, tempo: number): void {
    if (held === this.held) return
    this.held = held

    if (!held) this.fadeOut()
    else if (this.playing) this.press(tempo)
  }

  /** Playback starts: always with sound, also when the button is still held. */
  start(): void {
    this.playing = true
    this.wireOut()
  }

  /** Playback stops. What is silent stays silent until the next `start`. */
  stop(): void {
    this.playing = false
    this.cancelReturn()
  }

  /** Lets the sound be back at `time`, if the tape was stopped and let go. Offer it every beat. */
  bringBack(time: number): void {
    if (!this.nodes || this.held || this.opensAt !== null) return

    this.opensAt = time - OPEN_SECONDS
    this.nodes.back.gain.setTargetAtTime(1, this.opensAt, OPEN_SECONDS / 5)

    const wait = time - this.context.currentTime + GLIDE_SETTLE_SECONDS
    this.wireOutTimer = setTimeout(() => this.wireOut(), wait * 1000)
  }

  private press(tempo: number): void {
    // Still silent from the press before: it stays that way
    this.cancelReturn()
    if (this.nodes && this.opensAt === null) return

    this.wireOut()
    this.slowDown(tempo)
  }

  private slowDown(tempo: number): void {
    const now = this.context.currentTime
    const duration = (60 / tempo) * STOP_QUARTERS
    const { delay, tape } = (this.nodes = this.wireIn())

    // At a delay of t² / 2D the sound plays at speed 1 - t / D: from normal down to a standstill
    const curve = Float32Array.from(
      { length: CURVE_POINTS },
      (_, i) => ((i / (CURVE_POINTS - 1)) ** 2 * duration) / 2,
    )
    delay.delayTime.setValueCurveAtTime(curve, now, duration)

    const fade = duration * FADE_SHARE
    tape.gain.setTargetAtTime(0, now + duration - fade, fade / 7)
    delay.delayTime.setValueAtTime(0, now + duration + GLIDE_SETTLE_SECONDS)
  }

  /** Let go: what is still slowing down goes silent, until `bringBack`. */
  private fadeOut(): void {
    if (this.nodes) glide(this.nodes.tape.gain, 0, this.context.currentTime)
  }

  /** Stays silent, unless the sound is back already. */
  private cancelReturn(): void {
    const now = this.context.currentTime
    if (!this.nodes || this.opensAt === null || now >= this.opensAt) return

    clearTimeout(this.wireOutTimer)
    this.nodes.back.gain.cancelScheduledValues(now)
    this.opensAt = null
  }

  /** Puts the delay in the path, still at 0. */
  private wireIn(): Nodes {
    const delay = this.context.createDelay((60 / TEMPO.min) * (STOP_QUARTERS / 2))
    const tape = this.context.createGain()
    const back = this.context.createGain()
    back.gain.value = 0

    this.input.disconnect()
    this.input.connect(delay)
    delay.connect(tape)
    tape.connect(this.output)
    this.input.connect(back)
    back.connect(this.output)

    return { delay, tape, back }
  }

  private wireOut(): void {
    clearTimeout(this.wireOutTimer)
    this.opensAt = null
    if (!this.nodes) return

    this.input.disconnect()
    for (const node of Object.values(this.nodes)) node.disconnect()
    this.input.connect(this.output)
    this.nodes = null
  }
}
