import type { Track } from '@/domain/track.interface'
import { STEP_COUNT } from '@/domain/steps.ts'
import { audioEngine, type ScheduledHit } from './AudioEngine'
import type { Ticker } from './tickers'

export const SCHEDULER_INTERVAL_MS = 25
const AUDIO_LOOKAHEAD_SECONDS = 0.1
const START_DELAY_SECONDS = 0.05

type SchedulerOptions = {
  getTempo: () => number
  getTracks: () => Track[]
  onStep: (step: number) => void
  /** A hit is heard: at its own time, so swing and offset are included. */
  onHit?: (hit: ScheduledHit) => void
  /** Drives `schedule()` while playing. */
  ticker: Ticker
}

export class SequenceScheduler {
  private running = false
  private nextStep = 0
  private nextStepTime = 0
  /** Counts on from 0 while playing. */
  private bar = 0
  /** Per track id, the last bar in which it played, and the sample it played then. */
  private readonly playedBars = new Map<string, { bar: number; sampleUrl: string }>()
  private readonly visualTimers = new Set<ReturnType<typeof setTimeout>>()

  private readonly scheduledHits: ScheduledHit[] = []

  constructor(private readonly options: SchedulerOptions) {}

  start(): void {
    if (this.running) return
    this.running = true

    this.nextStep = 0
    this.bar = 0
    this.playedBars.clear()
    this.scheduledHits.length = 0

    const maximumEarlyOffset = this.getMaximumEarlyOffset()
    this.nextStepTime = audioEngine.currentTime + maximumEarlyOffset + START_DELAY_SECONDS

    this.schedule()

    this.options.ticker.start(() => this.schedule())
  }

  stop(): void {
    this.running = false
    this.options.ticker.stop()

    for (const timer of this.visualTimers) {
      clearTimeout(timer)
    }

    this.visualTimers.clear()
    this.nextStep = 0
    this.options.onStep(0)
    this.scheduledHits.length = 0
  }

  private schedule(): void {
    const now = audioEngine.currentTime
    const dispatchUntil = now + AUDIO_LOOKAHEAD_SECONDS
    const maximumEarlyOffset = this.getMaximumEarlyOffset()

    const scheduleUntil = dispatchUntil + maximumEarlyOffset

    this.scheduleHits(scheduleUntil)
    this.dispatchHits(dispatchUntil)
  }

  private scheduleHits(scheduleUntil: number) {
    while (this.nextStepTime < scheduleUntil) {
      this.scheduleHit(this.nextStep, this.nextStepTime)
      this.scheduleVisibleStep(this.nextStep, this.nextStepTime)
      this.advance()
    }
  }

  private dispatchHits(dispatchUntil: number) {
    this.scheduledHits.sort((a, b) => a.time - b.time)

    while (this.scheduledHits.length && this.scheduledHits[0]!.time < dispatchUntil) {
      const hit = this.scheduledHits.shift()!
      audioEngine.playSample(hit)
    }
  }

  private scheduleHit(stepIndex: number, straightTime: number): void {
    for (const track of this.options.getTracks()) {
      const step = track.steps[stepIndex]

      if (!step?.active || !track.sampleUrl || this.isResting(track)) continue

      this.playedBars.set(track.id, { bar: this.bar, sampleUrl: track.sampleUrl })

      const hit: ScheduledHit = {
        trackId: track.id,
        time: this.getTrackHitTime(track, stepIndex, straightTime),
        chokeGroup: track.chokeGroup,
        velocity: step.velocity,
        pitch: track.pitch,
        attack: track.attack,
        hold: track.hold,
        decay: track.decay,
      }

      this.scheduledHits.push(hit)
      this.scheduleVisibleHit(hit)
    }
  }

  /**
   * Whether the track sits this bar out, because it plays once in several bars. Counted from the
   * bar it last played in, so a step that is turned on, or a new sample, doesn't have to wait.
   */
  private isResting(track: Track): boolean {
    const played = this.playedBars.get(track.id)
    if (!played || played.sampleUrl !== track.sampleUrl) return false

    const barsSince = this.bar - played.bar
    return barsSince > 0 && barsSince < track.bars
  }

  private scheduleVisibleHit(hit: ScheduledHit): void {
    const delay = Math.max(0, (hit.time - audioEngine.currentTime) * 1000)

    const timer = setTimeout(() => {
      this.visualTimers.delete(timer)
      this.options.onHit?.(hit)
    }, delay)

    this.visualTimers.add(timer)
  }

  private scheduleVisibleStep(stepIndex: number, straightTime: number): void {
    const delay = Math.max(0, (straightTime - audioEngine.currentTime) * 1000)

    const timer = setTimeout(() => {
      this.visualTimers.delete(timer)
      this.options.onStep(stepIndex)
    }, delay)

    this.visualTimers.add(timer)
  }

  get stepDuration(): number {
    return 60 / this.options.getTempo() / 4
  }

  private advance(): void {
    this.nextStep = (this.nextStep + 1) % STEP_COUNT
    if (this.nextStep === 0) this.bar++
    this.nextStepTime += this.stepDuration
  }

  private isSwungStep(stepIndex: number, division: 8 | 16): boolean {
    return division === 16 ? stepIndex % 2 === 1 : stepIndex % 4 === 2
  }

  private getSwingOffset(track: Track, stepIndex: number): number {
    if (!this.isSwungStep(stepIndex, track.swingDivision)) {
      return 0
    }

    return this.calculateSwingOffset(track)
  }

  private getTrackHitTime(track: Track, stepIndex: number, straightTime: number): number {
    const swingOffset = this.getSwingOffset(track, stepIndex)
    const trackOffset = this.calculateTrackOffset(track)
    return straightTime + swingOffset + trackOffset
  }

  private calculateSwingOffset(track: Track): number {
    const subdivisionDuration =
      track.swingDivision === 16 ? this.stepDuration : this.stepDuration * 2

    return subdivisionDuration * ((2 * track.swing) / 100 - 1)
  }

  private calculateTrackOffset(track: Track): number {
    return track.offset / 1000
  }

  private getMaximumEarlyOffset(): number {
    let maximumEarlyOffset = 0

    for (const track of this.options.getTracks()) {
      const trackOffset = this.calculateTrackOffset(track)
      const swingOffset = this.calculateSwingOffset(track)

      // Only some steps swing, so the earliest hit can be either a straight or a swung one
      maximumEarlyOffset = Math.max(maximumEarlyOffset, -trackOffset, -(trackOffset + swingOffset))
    }

    return maximumEarlyOffset
  }
}
