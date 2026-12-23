import { createCrackle } from '@/audio/crackle.ts'
import { GLIDE_SETTLE_SECONDS, glide } from '@/audio/TrackChannel.ts'

/** Plays the vinyl crackle under the groove: only between `start` and `stop`, with the level above 0. */
export class CracklePlayer {
  /** Made when the crackle is first needed. */
  private buffer: AudioBuffer | null = null
  /** The loop that is sounding. One that fades out is no longer here. */
  private loop: { source: AudioBufferSourceNode; gain: GainNode } | null = null
  private level = 0
  private playing = false

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
  ) {}

  setLevel(level: number): void {
    if (level === this.level) return
    this.level = level
    this.update()
  }

  start(): void {
    this.playing = true
    this.update()
  }

  stop(): void {
    this.playing = false
    this.update()
  }

  private update(): void {
    const now = this.context.currentTime

    if (this.playing && this.level > 0) {
      this.loop ??= this.startLoop(now)
      glide(this.loop.gain.gain, this.level, now)
    } else if (this.loop) {
      glide(this.loop.gain.gain, 0, now)
      // Ends by itself, so that it costs nothing until it is needed again
      this.loop.source.stop(now + GLIDE_SETTLE_SECONDS)
      this.loop = null
    }
  }

  /** Starts the loop, still silent. */
  private startLoop(now: number) {
    const source = this.context.createBufferSource()
    source.buffer = this.buffer ??= this.createBuffer()
    source.loop = true

    const gain = this.context.createGain()
    gain.gain.value = 0

    source.connect(gain)
    gain.connect(this.output)
    source.start(now)

    return { source, gain }
  }

  private createBuffer(): AudioBuffer {
    const { sampleRate } = this.context
    const samples = createCrackle(sampleRate, Math.random)
    const buffer = this.context.createBuffer(1, samples.length, sampleRate)
    buffer.getChannelData(0).set(samples)
    return buffer
  }
}
