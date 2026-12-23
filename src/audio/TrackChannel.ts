import {
  TRACK_PARAMETERS,
  type TrackParameterName,
  type TrackParameters,
} from '@/domain/sound-parameters.ts'
import { tempoSpeed } from '@/domain/tempo.ts'
import type { TimeDivision } from '@/domain/time-division.interface.ts'

/** The filter's Q, in dB, which is what a Web Audio lowpass filter takes. */
export const FILTER_Q = 0.7
const RELEASE_SECONDS = 0.005
/** Added to the delay's tail before it's skipped, for the send's glide down to 0. */
export const DELAY_SKIP_MARGIN_SECONDS = 0.1
/** How long a `glide` takes to arrive, near enough to bypass an effect without a click. */
export const GLIDE_SETTLE_SECONDS = 0.1

/** Moves to a new value quickly, but gradually enough not to click. */
export function glide(parameter: AudioParam, value: number, now: number): void {
  parameter.cancelScheduledValues(now)
  parameter.setTargetAtTime(value, now, 0.01)
}

/** What a channel needs to play one hit. */
export interface Hit {
  time: number
  velocity: number
  pitch: number
  /** The tempo when the hit starts. */
  tempo: number
  /** The tempo at which its sample plays at its own speed, or `null` if it ignores the tempo. */
  presetTempo: number | null
  attack: number
  hold: number
  decay: number
}

/** How many times as fast as its sample a hit plays, from its pitch and the tempo. */
function playbackSpeed({ pitch, presetTempo }: Hit, tempo: number): number {
  return tempoSpeed(presetTempo, tempo) * Math.pow(2, pitch / 12)
}

/** One hit of a sample. */
export class Voice {
  constructor(
    private readonly context: AudioContext,
    private readonly source: AudioBufferSourceNode,
    /** Fades the hit out when it's cut off, on top of its envelope, which it leaves alone. */
    private readonly releaseGain: GainNode,
    private readonly hit: Hit,
  ) {
    source.playbackRate.setValueAtTime(playbackSpeed(hit, hit.tempo), hit.time)
  }

  /**
   * Plays on at the speed of a new tempo from `time`, if the hit follows the tempo. Without a
   * glide: that would make a loop drift off the drums.
   */
  changeTempo(tempo: number, time: number): void {
    if (this.hit.presetTempo === null) return
    this.source.playbackRate.setValueAtTime(playbackSpeed(this.hit, tempo), time)
  }

  /**
   * Fades out just in time to be silent at `stopTime`. Cancelling the envelope's decay ramp instead
   * would make the browser hold the hit's full velocity, which clicks.
   */
  release(stopTime: number): void {
    const releaseStart = Math.max(this.context.currentTime, stopTime - RELEASE_SECONDS)
    const gain = this.releaseGain.gain

    gain.setValueAtTime(1, releaseStart)
    gain.linearRampToValueAtTime(0, stopTime)

    this.source.stop(stopTime)
  }
}

/** The effects chain a track plays through, from input to mute, and its send into the shared reverb. */
export class TrackChannel {
  /** The most recent hit. A track plays one at a time. */
  voice: Voice | null = null

  /** Where hits come in. From here the sound skips the effects that are at neutral. */
  private readonly input: GainNode
  private readonly bitcrusher: AudioWorkletNode
  private readonly distortion: WaveShaperNode
  private readonly filter: BiquadFilterNode
  private readonly volume: GainNode
  private readonly panner: StereoPannerNode
  private readonly delaySend: GainNode
  private readonly delay: DelayNode
  private readonly delayFeedback: GainNode
  private readonly preReverbMix: GainNode
  private readonly reverbSend: GainNode
  private readonly mute: GainNode

  private readonly applied: Partial<TrackParameters> = {}
  private distorting = false
  private crushing = false
  private echoing = false
  /** Pending while the send is at 0 but the echoes are still ringing out. */
  private delaySkipTimer: ReturnType<typeof setTimeout> | null = null
  private tempo = 0
  /** The sends that `openSend` made and that are still connected. */
  private readonly openSends = new Set<GainNode>()

  constructor(
    private readonly context: AudioContext,
    /** What the next hit plays. Changing it leaves the effects and a sounding hit alone. */
    public sample: AudioBuffer,
    /** The shared reverb. The channel only sends into it, and never disconnects it. */
    reverb: AudioNode,
    output: AudioNode,
  ) {
    this.input = context.createGain()

    this.bitcrusher = new AudioWorkletNode(context, 'bitcrusher', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    })

    this.distortion = context.createWaveShaper()
    this.distortion.oversample = '2x'

    this.filter = context.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = TRACK_PARAMETERS.filter.default
    this.filter.Q.value = FILTER_Q

    this.volume = context.createGain()
    this.panner = context.createStereoPanner()

    this.delaySend = context.createGain()
    this.delaySend.gain.value = TRACK_PARAMETERS.delay.default
    this.delay = context.createDelay(4)
    this.delayFeedback = context.createGain()
    this.delayFeedback.gain.value = TRACK_PARAMETERS.delayFeedback.default

    this.preReverbMix = context.createGain()
    this.reverbSend = context.createGain()
    this.reverbSend.gain.value = TRACK_PARAMETERS.reverb.default

    this.mute = context.createGain()

    this.route()
    this.filter.connect(this.volume)
    this.volume.connect(this.panner)
    this.panner.connect(this.preReverbMix)

    // Delay
    // The loop from `delaySend` on is only wired in while the delay is in use, see `routeDelay()`
    this.panner.connect(this.delaySend)

    this.preReverbMix.connect(this.mute)
    this.mute.connect(output)

    // Reverb: after mute, so that muting also stops what the track sends into it
    this.mute.connect(this.reverbSend)
    this.reverbSend.connect(reverb)
  }

  /** Brings the channel in line with the track. Only touches what changed since the last time. */
  update(track: TrackParameters, tempo: number, audible: boolean): void {
    if (tempo !== this.tempo) {
      this.tempo = tempo
      // Echoes follow the tempo, so their time has to be worked out again
      delete this.applied.delayDivision
    }

    for (const name of Object.keys(this.setters) as TrackParameterName[]) {
      this.apply(name, track[name])
    }

    const muteGain = audible ? 1 : 0
    if (this.mute.gain.value !== muteGain) this.mute.gain.value = muteGain
  }

  play(hit: Hit): Voice {
    const { time, velocity, attack, hold, decay } = hit
    this.voice?.release(time)

    const source = this.context.createBufferSource()
    source.buffer = this.sample

    const gain = this.context.createGain()
    const safeVelocity = Math.min(1, Math.max(0, velocity))
    gain.gain.setValueAtTime(0, time)
    const attackEnd = time + attack / 1000
    gain.gain.linearRampToValueAtTime(safeVelocity, attackEnd)

    const releaseGain = this.context.createGain()

    source.connect(gain)
    gain.connect(releaseGain)
    releaseGain.connect(this.input)
    source.start(time)

    if (decay < TRACK_PARAMETERS.decay.max) {
      const holdEnd = attackEnd + hold / 1000
      const decayEnd = holdEnd + Math.max(decay / 1000, 0.001)

      // A ramp starts at the event before it: without this one, the hold would be part of the fade
      gain.gain.setValueAtTime(safeVelocity, holdEnd)
      gain.gain.exponentialRampToValueAtTime(0.0001, decayEnd)
      source.stop(decayEnd)
    }

    this.voice = new Voice(this.context, source, releaseGain, hit)
    return this.voice
  }

  /**
   * Also sends the track into `target`, after its mute. Returns what closes the send again. Every
   * send has its own gain, so one that is still gliding shut doesn't get in the way of the next.
   */
  openSend(target: AudioNode): () => void {
    const send = this.context.createGain()
    send.gain.value = 0
    this.mute.connect(send)
    send.connect(target)
    this.openSends.add(send)
    this.glide(send.gain, 1)

    return () => {
      this.glide(send.gain, 0)
      setTimeout(() => {
        // Not when the channel was removed meanwhile: that already disconnected it
        if (!this.openSends.delete(send)) return
        this.mute.disconnect(send)
        send.disconnect()
      }, GLIDE_SETTLE_SECONDS * 1000)
    }
  }

  /**
   * Silences the channel for good, including its echoes and its send into the shared reverb.
   * What it already sent into the reverb rings out.
   */
  remove(): void {
    this.voice?.release(this.context.currentTime)
    this.cancelDelaySkip()

    // The crusher would otherwise keep running for as long as the context does
    this.bitcrusher.port.postMessage('stop')

    for (const node of [
      this.input,
      this.bitcrusher,
      this.distortion,
      this.filter,
      this.volume,
      this.panner,
      this.delaySend,
      this.delay,
      this.delayFeedback,
      this.preReverbMix,
      this.reverbSend,
      this.mute,
      ...this.openSends,
    ]) {
      node.disconnect()
    }
    this.openSends.clear()
  }

  private apply<Name extends TrackParameterName>(name: Name, value: TrackParameters[Name]): void {
    if (this.applied[name] === value) return

    this.applied[name] = value
    this.setters[name]?.(value)
  }

  /**
   * Sends a sound parameter to the effects chain, which keeps it until it changes.
   * `null`: not part of that chain. The scheduler reads the current value for every hit,
   * to decide when it plays (swing, offset, bars) or how that one hit sounds (pitch, envelope).
   */
  private readonly setters: {
    [Name in TrackParameterName]: ((value: TrackParameters[Name]) => void) | null
  } = {
    volume: (value) => this.glide(this.volume.gain, value),
    pan: (value) => this.glide(this.panner.pan, value),
    reverb: (value) => this.glide(this.reverbSend.gain, Math.sin(value * Math.PI * 0.5)),
    pitch: null,
    attack: null,
    hold: null,
    filter: (value) =>
      this.glide(this.filter.frequency, Math.min(this.context.sampleRate / 2, value)),
    decay: null,
    distortion: (value) => {
      this.distortion.curve = createDistortionCurve(value)
      this.distorting = value > 0
      this.route()
    },
    delay: (value) => {
      this.glide(this.delaySend.gain, value)
      if (value > 0) {
        this.cancelDelaySkip()
        this.routeDelay(true)
      } else if (this.echoing) {
        this.skipDelayAfterTail()
      }
    },
    delayFeedback: (value) => {
      this.glide(this.delayFeedback.gain, value)
      if (this.delaySkipTimer) this.skipDelayAfterTail()
    },
    delayDivision: (value) => {
      this.glide(this.delay.delayTime, delaySeconds(value, this.tempo))
      if (this.delaySkipTimer) this.skipDelayAfterTail()
    },
    bitDepth: (value) => {
      this.glide(this.bitcrusher.parameters.get('bitDepth')!, value)
      this.routeCrusher()
    },
    sampleRateReduction: (value) => {
      this.glide(this.bitcrusher.parameters.get('sampleRateReduction')!, value)
      this.routeCrusher()
    },
    swing: null,
    swingDivision: null,
    offset: null,
    bars: null,
  }

  /** Skipped at 16 bits and rate 1. Kept, not stopped, so it can come straight back. */
  private routeCrusher(): void {
    const crushing = !this.isNeutral('bitDepth') || !this.isNeutral('sampleRateReduction')

    if (crushing === this.crushing) return
    this.crushing = crushing
    this.route()
  }

  /** Whether a sound parameter is at its default, or not applied yet. */
  private isNeutral(name: TrackParameterName): boolean {
    const value = this.applied[name]
    return value === undefined || value === TRACK_PARAMETERS[name].default
  }

  /**
   * Connects `input` to the filter through the effects that are in use. At neutral they would
   * pass the sound unchanged, so switching while one is at neutral can't be heard.
   */
  private route(): void {
    const chain: AudioNode[] = [this.input]
    if (this.crushing) chain.push(this.bitcrusher)
    if (this.distorting) chain.push(this.distortion)
    chain.push(this.filter)

    // Each of these has one place to go in the chain, so they can be disconnected entirely
    this.input.disconnect()
    this.bitcrusher.disconnect()
    this.distortion.disconnect()
    for (let i = 1; i < chain.length; i++) chain[i - 1]!.connect(chain[i]!)
  }

  /**
   * Skips the delay once its echoes have died away, waiting from now. Called again when the tail
   * gets longer or shorter, which errs on the long side, so it never cuts a tail off.
   */
  private skipDelayAfterTail(): void {
    this.cancelDelaySkip()

    // Only runs after the send has been up, so both have been applied by then
    const feedback = this.applied.delayFeedback!
    const division = this.applied.delayDivision!
    const wait =
      delayTailSeconds(feedback, delaySeconds(division, this.tempo)) + DELAY_SKIP_MARGIN_SECONDS

    this.delaySkipTimer = setTimeout(() => {
      this.delaySkipTimer = null
      this.routeDelay(false)
    }, wait * 1000)
  }

  private cancelDelaySkip(): void {
    if (!this.delaySkipTimer) return
    clearTimeout(this.delaySkipTimer)
    this.delaySkipTimer = null
  }

  /**
   * Wires the delay's loop in or out. Skipped, the loop is fully disconnected: a connected loop
   * keeps being processed even when it only carries silence.
   */
  private routeDelay(echoing: boolean): void {
    if (echoing === this.echoing) return
    this.echoing = echoing

    this.delaySend.disconnect()
    this.delay.disconnect()
    this.delayFeedback.disconnect()
    if (!echoing) return

    this.delaySend.connect(this.delay)
    this.delay.connect(this.preReverbMix)
    this.delay.connect(this.delayFeedback)
    this.delayFeedback.connect(this.delay)
  }

  private glide(parameter: AudioParam, value: number): void {
    glide(parameter, value, this.context.currentTime)
  }
}

/**
 * How long an echo tail takes to fall below -60 dB after the send stops: each repeat is `feedback`
 * times the one before, and the first repeat comes one delay time after the last sound sent.
 * Without feedback that is just the one repeat.
 */
export function delayTailSeconds(feedback: number, delaySeconds: number): number {
  // -log10(0) is Infinity, so feedback 0 needs no special case
  const repeats = 3 / -Math.log10(feedback)
  return (repeats + 1) * delaySeconds
}

function delaySeconds(division: TimeDivision, tempo: number): number {
  const quarterNote = 60 / tempo

  switch (division) {
    case '1/4':
      return quarterNote
    case '1/8':
      return quarterNote / 2
    case '1/8T':
      return quarterNote / 3
    case '1/16':
      return quarterNote / 4
  }
}

export function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const sampleCount = 2048
  const curve = new Float32Array(sampleCount)

  const drive = 1 + amount * 33
  const normalization = Math.tanh(drive)

  for (let i = 0; i < sampleCount; i++) {
    const input = (i / (sampleCount - 1)) * 2 - 1
    const distorted = Math.tanh(input * drive) / normalization
    curve[i] = input + (distorted - input) * amount
  }

  return curve
}
