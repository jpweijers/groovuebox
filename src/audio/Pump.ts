import { glide } from '@/audio/TrackChannel.ts'

/** How quickly a dip goes down, and how long after the hit it starts to come back. */
const DIP_TIME_CONSTANT = 0.003
const DIP_SECONDS = 0.015
/** The time constant of the way back, in quarter notes: after one quarter note it is back. */
const RECOVERY_QUARTERS = 0.2

/**
 * The sidechain pump: what comes in here dips on every kick and comes back in time with the tempo.
 * It always stays in the path: one gain costs next to nothing, and rewiring could click.
 */
export class Pump {
  /** Where everything that dips comes in. */
  readonly input: GainNode
  private amount = 0

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
  ) {
    this.input = context.createGain()
    this.input.connect(output)
  }

  /** From 0, no pump, to 1. Applies from the next kick. */
  set(amount: number): void {
    this.amount = amount
  }

  /** Dips for a kick at `time`. Both moves start at the current level, so nothing jumps. */
  kick(time: number, velocity: number, tempo: number): void {
    if (this.amount === 0) return

    const depth = this.amount * Math.min(1, Math.max(0, velocity))
    const { gain } = this.input
    gain.setTargetAtTime(1 - depth, time, DIP_TIME_CONSTANT)
    gain.setTargetAtTime(1, time + DIP_SECONDS, (60 / tempo) * RECOVERY_QUARTERS)
  }

  /** Cancels the dips to come and comes back up right away. */
  stop(): void {
    glide(this.input.gain, 1, this.context.currentTime)
  }
}
