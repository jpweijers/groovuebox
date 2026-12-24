import type { ChokeGroup } from '@/domain/choke-groups.enum.ts'
import type { GrooveBoxState } from '@/domain/groovebox-state.interface.ts'
import {
  COMPRESSION_PARAMETERS,
  type Compression,
  type CompressionParameterName,
} from '@/domain/sound-parameters.ts'
import type { Track } from '@/domain/track.interface.ts'
import { KNEE_DB, LOOKAHEAD_SECONDS, makeupGainDb, toLinear } from '@/audio/compression.ts'
import { glide, TrackChannel, type Hit, type Voice } from '@/audio/TrackChannel.ts'
import { CracklePlayer } from '@/audio/CracklePlayer.ts'
import { DjFilter } from '@/audio/DjFilter.ts'
import { Pump } from '@/audio/Pump.ts'
import { TapeStop } from '@/audio/TapeStop.ts'
import { TapeWobble } from '@/audio/TapeWobble.ts'
import { ThrowEcho } from '@/audio/ThrowEcho.ts'
import { sampleLibrary } from '@/audio/SampleLibrary.ts'
import bitcrusherUrl from '@/audio/Bitcrusher.ts?worker&url'

/** The part of the groovebox that determines what you hear. */
export type AudibleState = Pick<
  GrooveBoxState,
  'tempo' | 'compression' | 'master' | 'tracks' | 'soloedTrackIds' | 'thrownTrackId' | 'heldButtons'
>

/** A hit for one track, with the choke group it belongs to. */
export interface ScheduledHit extends Hit {
  trackId: string
  chokeGroup: ChokeGroup
}

/** The latest sound of the whole mix, before and after the compressor, with its effects. Both line up in time. */
export interface MixSamples {
  before: Float32Array<ArrayBuffer>
  after: Float32Array<ArrayBuffer>
  sampleRate: number
  /** The audio time in seconds at which the samples end. */
  time: number
}

/** How many samples a measurement holds: at 48 kHz 170 ms, so a few slow frames miss nothing. */
const MEASURED_SAMPLES = 8192

/** Everything that lives as long as the audio context. */
interface Output {
  context: AudioContext
  /** Where tracks and reverb come together. */
  music: GainNode
  /** In front of `music`, for all but the kick. */
  pump: Pump
  /** The echo of THROW, which plays into `pump`. */
  throwEcho: ThrowEcho
  /** Between `music` and `master`. */
  wobble: TapeWobble
  /** Where the crackle joins the music. */
  master: GainNode
  /** Between `master` and the DJ filter, so that it slows down the crackle too. */
  tapeStop: TapeStop
  /** Between the tape stop and the compressor. */
  djFilter: DjFilter
  /** Plays into `master`, so that the DJ filter also filters the crackle. */
  crackle: CracklePlayer
  compressor: DynamicsCompressorNode
  /** Cancels the compressor's automatic gain and adds the make-up knob. */
  makeup: GainNode
  beforeAnalyser: AnalyserNode
  afterAnalyser: AnalyserNode
  /** What `readMix` fills and returns, so that measuring every frame makes no garbage. */
  measured: { before: Float32Array<ArrayBuffer>; after: Float32Array<ArrayBuffer> }
  /** The one reverb all tracks send into. Its output goes into `pump`. */
  reverb: ConvolverNode
}

class AudioEngine {
  private output: Output | null = null
  private state: AudibleState | null = null
  private startAttempt = 0

  /** Cleared when it fails, so that the next `start` tries again. */
  private crusherLoading: Promise<void> | null = null
  /** Channels need the crusher, which can only be loaded after a click. */
  private crusherLoaded = false
  private readonly channels = new Map<string, TrackChannel>()
  private readonly chokeVoices = new Map<ChokeGroup, Voice>()
  private readonly appliedCompression: Partial<Compression> = {}

  constructor() {
    // Gives a track its sample once it is there, or silences it when it failed
    sampleLibrary.onSettled(() => {
      // Before that, `start` brings the tracks up to date when it is ready
      if (this.output && this.state && this.crusherLoaded) {
        this.updateChannels(this.output, this.state)
      }
    })
  }

  /** Makes the sound match the groovebox. Safe to call at any time, also before `start`. */
  update(state: AudibleState): void {
    this.state = state
    // Browsers only allow audio after a click, so `start` is what creates the output
    if (!this.output) return

    this.updateCompressor(this.output, state.compression)
    this.output.wobble.set(state.master.wobble)
    this.output.pump.set(state.master.pump)
    this.output.tapeStop.set(state.heldButtons.includes('tape'), state.tempo)
    this.output.djFilter.set(state.master.djFilter)
    this.output.crackle.setLevel(state.master.crackle)
    this.updateChannels(this.output, state)
    // After the channels, so that a new or removed one counts
    this.output.throwEcho.set(this.channels.get(state.thrownTrackId ?? '') ?? null, state.tempo)
  }

  /** Whether sound can come out. False before the first `start`, and when the browser paused the context. */
  get isRunning(): boolean {
    return this.output?.context.state === 'running'
  }

  /**
   * How long after `currentTime` a sound is heard, in seconds, mostly Bluetooth. 0 before the first
   * `start`, as it creates no `AudioContext`, and when the browser doesn't report it. At most 1, so
   * that a wrong value can't freeze the displays.
   */
  get outputLatency(): number {
    return Math.min(this.output?.context.outputLatency ?? 0, 1)
  }

  /** Gets ready to play. Returns false if `stop` was called before it was ready. */
  async start(): Promise<boolean> {
    const attempt = ++this.startAttempt
    const { context, crackle, tapeStop } = this.getOutput()

    // WebKit sets 'interrupted' (not 'suspended') when the app comes back from the background
    if (context.state !== 'running') await context.resume()
    // Channels are created as soon as their sample is there, and they need the crusher
    await this.loadCrusher(context)
    // A sample that can't be loaded only silences its own track
    await sampleLibrary.prepare((this.state?.tracks ?? []).map((track) => track.sampleUrl))

    if (attempt !== this.startAttempt) return false

    if (this.state) this.update(this.state)
    tapeStop.start()
    crackle.start()
    return true
  }

  /**
   * Stops all samples and the crackle, ends the pump, and cancels a `start` that is not ready yet.
   * Echoes and reverb ring out.
   */
  stop(): void {
    this.startAttempt++
    this.output?.crackle.stop()
    this.output?.pump.stop()
    this.output?.tapeStop.stop()

    for (const channel of this.channels.values()) {
      channel.voice?.release(this.currentTime)
    }
  }

  playSample(hit: ScheduledHit): void {
    const { trackId, time, chokeGroup } = hit
    const channel = this.channels.get(trackId)
    // Its sample is still loading or could not be loaded
    if (!channel) return

    const choked = this.chokeVoices.get(chokeGroup)
    // A channel already releases its own previous voice
    if (choked !== channel.voice) choked?.release(time)

    const voice = channel.play(hit)
    if (chokeGroup) this.chokeVoices.set(chokeGroup, voice)

    // Also when the kick is muted: the channel plays it, and only its mute silences it
    if (this.state!.tracks.some((track) => track.id === trackId && track.type === 'kick')) {
      // With a channel there is an output
      this.output!.pump.kick(time, hit.velocity, hit.tempo)
    }
  }

  /** Lets the sounding hits follow a new tempo from `time`. Call it in time order with `playSample`. */
  changeTempo(tempo: number, time: number): void {
    for (const channel of this.channels.values()) {
      channel.voice?.changeTempo(tempo, time)
    }
  }

  /** Lets a stopped tape that was let go be back at `time`. Call it for every beat. */
  bringBackTape(time: number): void {
    this.output?.tapeStop.bringBack(time)
  }

  /**
   * Measures the mix. Gives null before the first `start`: it creates no `AudioContext`.
   * Every call fills and returns the same two arrays: read them right away, and don't keep them.
   */
  readMix(): MixSamples | null {
    if (!this.output) return null

    const { context, beforeAnalyser, afterAnalyser, measured } = this.output
    const { before, after } = measured
    beforeAnalyser.getFloatTimeDomainData(before)
    afterAnalyser.getFloatTimeDomainData(after)

    return { before, after, sampleRate: context.sampleRate, time: context.currentTime }
  }

  get currentTime(): number {
    return this.getOutput().context.currentTime
  }

  private getOutput(): Output {
    if (!this.output) {
      // iOS puts Web Audio in the "ambient" category by default, which the silent switch mutes
      if (navigator.audioSession) navigator.audioSession.type = 'playback'
      const context = new AudioContext()
      const music = context.createGain()
      const master = context.createGain()
      const compressor = context.createDynamicsCompressor()
      compressor.knee.value = KNEE_DB
      const makeup = context.createGain()
      compressor.connect(makeup)
      makeup.connect(context.destination)

      // Side branches that only listen: they don't reach the speakers
      const lookahead = context.createDelay(LOOKAHEAD_SECONDS)
      lookahead.delayTime.value = LOOKAHEAD_SECONDS
      const beforeAnalyser = createAnalyser(context)
      const afterAnalyser = createAnalyser(context)
      lookahead.connect(beforeAnalyser)
      makeup.connect(afterAnalyser)
      // Connects `mix` to the compressor and its measurement
      const mix = context.createGain()
      const djFilter = new DjFilter(context, mix, [compressor, lookahead])

      // One convolver for all tracks: one per track is too much work for slower phones
      const pump = new Pump(context, music)
      const reverb = context.createConvolver()
      reverb.buffer = createReverbImpulse(context)
      reverb.connect(pump.input)

      this.output = {
        context,
        music,
        pump,
        throwEcho: new ThrowEcho(context, pump.input),
        // Connects `music` to `master`
        wobble: new TapeWobble(context, music, master),
        master,
        // Connects `master` to `mix`
        tapeStop: new TapeStop(context, master, mix),
        djFilter,
        crackle: new CracklePlayer(context, master),
        compressor,
        makeup,
        beforeAnalyser,
        afterAnalyser,
        measured: {
          before: new Float32Array(beforeAnalyser.fftSize),
          after: new Float32Array(afterAnalyser.fftSize),
        },
        reverb,
      }
    }

    return this.output
  }

  private updateCompressor(
    { context, compressor, makeup }: Output,
    compression: Compression,
  ): void {
    const changed = new Set<CompressionParameterName>()

    for (const name of Object.keys(COMPRESSION_PARAMETERS) as CompressionParameterName[]) {
      if (this.appliedCompression[name] === compression[name]) continue

      this.appliedCompression[name] = compression[name]
      changed.add(name)
      // The make-up is not a parameter of the compressor: it is the gain behind it
      if (name !== 'makeup') glide(compressor[name], compression[name], context.currentTime)
    }

    // Moves along with the compressor's own gain, so that turning threshold or ratio keeps the level
    if (changed.has('threshold') || changed.has('ratio') || changed.has('makeup')) {
      const { threshold, ratio, makeup: makeupDb } = compression
      glide(makeup.gain, toLinear(makeupDb - makeupGainDb(threshold, ratio)), context.currentTime)
    }
  }

  private updateChannels(output: Output, { tracks, tempo, soloedTrackIds }: AudibleState): void {
    const trackIds = new Set(tracks.map((track) => track.id))
    for (const [id, channel] of this.channels) {
      if (trackIds.has(id)) continue

      channel.remove()
      this.channels.delete(id)
    }

    for (const track of tracks) {
      let channel = this.channels.get(track.id)
      const sample = sampleLibrary.sample(track.sampleUrl)

      if (sample === 'failed') {
        // Silent, like a track without a sample. A new channel gets all settings back from the track
        channel?.remove()
        this.channels.delete(track.id)
        continue
      }

      if (sample === 'loading' || sample === null) {
        // Until the new sample is there, the track keeps playing its old one, and a ringing hit rings out
        if (!channel) continue
      } else if (!channel) {
        channel = createChannel(output, track, sample)
        this.channels.set(track.id, channel)
      } else {
        channel.sample = sample
      }

      channel.update(track, tempo, isAudible(track, soloedTrackIds))
    }
  }

  private async loadCrusher(context: AudioContext): Promise<void> {
    this.crusherLoading ??= context.audioWorklet
      .addModule(bitcrusherUrl)
      .catch((error: unknown) => {
        // Try again on the next start
        this.crusherLoading = null
        throw error
      })
    await this.crusherLoading
    this.crusherLoaded = true
  }
}

/** The kick goes around the pump. A track keeps its type, so its way out is chosen once. */
function createChannel(
  { context, music, pump, reverb }: Output,
  { type }: Track,
  sample: AudioBuffer,
): TrackChannel {
  return new TrackChannel(context, sample, reverb, type === 'kick' ? music : pump.input)
}

function createAnalyser(context: AudioContext): AnalyserNode {
  const analyser = context.createAnalyser()
  analyser.fftSize = MEASURED_SAMPLES
  return analyser
}

function isAudible(track: Track, soloedTrackIds: string[]): boolean {
  return soloedTrackIds.length > 0 ? soloedTrackIds.includes(track.id) : !track.muted
}

function createReverbImpulse(context: AudioContext): AudioBuffer {
  const duration = 2
  const sampleCount = Math.floor(context.sampleRate * duration)
  const impulse = context.createBuffer(2, sampleCount, context.sampleRate)

  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const samples = impulse.getChannelData(channel)

    for (let index = 0; index < sampleCount; index++) {
      const progress = index / sampleCount
      const envelope = Math.pow(1 - progress, 2.5)
      samples[index] = (Math.random() * 2 - 1) * envelope
    }
  }

  return impulse
}

export const audioEngine = new AudioEngine()
