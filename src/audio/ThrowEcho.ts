import { TEMPO } from '@/domain/tempo.ts'
import {
  DELAY_SKIP_MARGIN_SECONDS,
  delayTailSeconds,
  glide,
  type TrackChannel,
} from '@/audio/TrackChannel.ts'

/** The echo comes back every dotted eighth. */
const ECHO_QUARTERS = 0.75
const FEEDBACK = 0.6

interface Nodes {
  delay: DelayNode
  feedback: GainNode
}

/** The one echo that THROW sends a track into. It only exists from a throw until its echoes have died away. */
export class ThrowEcho {
  private nodes: Nodes | null = null
  private channel: TrackChannel | null = null
  private closeSend: (() => void) | null = null
  private tempo = 0
  /** Pending while nothing is thrown but the echoes are still ringing out. */
  private wireOutTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
  ) {}

  /** Throws this channel from now on, or none. The echoes of an earlier throw ring out. */
  set(channel: TrackChannel | null, tempo: number): void {
    this.follow(tempo)
    if (channel === this.channel) return
    this.channel = channel

    this.closeSend?.()
    this.closeSend = null
    if (channel) {
      clearTimeout(this.wireOutTimer)
      this.nodes ??= this.wireIn()
      this.closeSend = channel.openSend(this.nodes.delay)
    } else {
      this.wireOutAfterTail()
    }
  }

  private follow(tempo: number): void {
    if (tempo === this.tempo) return
    this.tempo = tempo
    if (!this.nodes) return

    glide(this.nodes.delay.delayTime, this.echoSeconds, this.context.currentTime)
    if (!this.channel) this.wireOutAfterTail()
  }

  private get echoSeconds(): number {
    return (60 / this.tempo) * ECHO_QUARTERS
  }

  private wireIn(): Nodes {
    const delay = this.context.createDelay((60 / TEMPO.min) * ECHO_QUARTERS)
    // Set and not glided to, which would bend the pitch of the first echo
    delay.delayTime.value = this.echoSeconds
    const feedback = this.context.createGain()
    feedback.gain.value = FEEDBACK

    delay.connect(this.output)
    delay.connect(feedback)
    feedback.connect(delay)

    return { delay, feedback }
  }

  /** Waits from now. Called again when the tempo changes the length of the tail. */
  private wireOutAfterTail(): void {
    clearTimeout(this.wireOutTimer)

    const wait = delayTailSeconds(FEEDBACK, this.echoSeconds) + DELAY_SKIP_MARGIN_SECONDS
    this.wireOutTimer = setTimeout(() => {
      this.nodes?.delay.disconnect()
      this.nodes?.feedback.disconnect()
      this.nodes = null
    }, wait * 1000)
  }
}
