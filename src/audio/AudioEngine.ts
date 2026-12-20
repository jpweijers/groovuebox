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
import bitcrusherUrl from '@/audio/Bitcrusher.ts?worker&url'

/** The part of the groovebox that determines what you hear. */
export type AudibleState = Pick<
  GrooveBoxState,
  'tempo' | 'compression' | 'tracks' | 'soloedTrackIds'
>

/** A hit for one track, with the choke group it belongs to. */
export interface ScheduledHit extends Hit {
  trackId: string
  chokeGroup: ChokeGroup
}

/** The latest sound of the whole mix, before and after the compressor. Both line up in time. */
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
  master: GainNode
  compressor: DynamicsCompressorNode
  /** Cancels the compressor's automatic gain and adds the make-up knob. */
  makeup: GainNode
  beforeAnalyser: AnalyserNode
  afterAnalyser: AnalyserNode
  /** What `readMix` fills and returns, so that measuring every frame makes no garbage. */
  measured: { before: Float32Array<ArrayBuffer>; after: Float32Array<ArrayBuffer> }
  /** The one reverb all tracks send into. Its output goes into `master`. */
  reverb: ConvolverNode
}

class AudioEngine {
  private output: Output | null = null
  private state: AudibleState | null = null
  private startAttempt = 0

  private readonly loads = new Map<string, Promise<void>>()
  private readonly samples = new Map<string, AudioBuffer>()
  /** Samples that could not be loaded. Their tracks stay silent until the next `start`. */
  private readonly failedSamples = new Set<string>()
  /** Channels need the crusher, which can only be loaded after a click. */
  private crusherLoaded = false
  private readonly channels = new Map<string, TrackChannel>()
  private readonly chokeVoices = new Map<ChokeGroup, Voice>()
  private readonly appliedCompression: Partial<Compression> = {}

  /** Makes the sound match the groovebox. Safe to call at any time, also before `start`. */
  update(state: AudibleState): void {
    this.state = state
    // Browsers only allow audio after a click, so `start` is what creates the output
    if (!this.output) return

    this.updateCompressor(this.output, state.compression)
    this.updateChannels(this.output, state)
  }

  /** Whether sound can come out. False before the first `start`, and when the browser paused the context. */
  get isRunning(): boolean {
    return this.output?.context.state === 'running'
  }

  /** Gets ready to play. Returns false if `stop` was called before it was ready. */
  async start(): Promise<boolean> {
    const attempt = ++this.startAttempt
    const { context } = this.getOutput()

    // WebKit sets 'interrupted' (not 'suspended') when the app comes back from the background
    if (context.state !== 'running') await context.resume()
    this.failedSamples.clear()
    await this.load(context)

    if (attempt !== this.startAttempt) return false

    if (this.state) this.update(this.state)
    return true
  }

  /** Stops all samples and cancels a `start` that is not ready yet. Echoes and reverb ring out. */
  stop(): void {
    this.startAttempt++

    for (const channel of this.channels.values()) {
      channel.voice?.release(this.currentTime)
    }
  }

  /**
   * Loads a sample and keeps it, so that playing it later does not fetch it again.
   * Needs no click: it creates no `AudioContext`.
   */
  async loadSample(url: string): Promise<AudioBuffer> {
    await this.loadOnce(url, async () => {
      this.samples.set(url, await fetchSample(url))
    })

    return this.samples.get(url)!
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
      const master = context.createGain()
      const compressor = context.createDynamicsCompressor()
      compressor.knee.value = KNEE_DB
      const makeup = context.createGain()
      master.connect(compressor)
      compressor.connect(makeup)
      makeup.connect(context.destination)

      // Side branches that only listen: they don't reach the speakers
      const lookahead = context.createDelay(LOOKAHEAD_SECONDS)
      lookahead.delayTime.value = LOOKAHEAD_SECONDS
      const beforeAnalyser = createAnalyser(context)
      const afterAnalyser = createAnalyser(context)
      master.connect(lookahead)
      lookahead.connect(beforeAnalyser)
      makeup.connect(afterAnalyser)

      // One convolver for all tracks: one per track is too much work for slower phones
      const reverb = context.createConvolver()
      reverb.buffer = createReverbImpulse(context)
      reverb.connect(master)

      this.output = {
        context,
        master,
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

  private updateChannels(
    { context, master, reverb }: Output,
    { tracks, tempo, soloedTrackIds }: AudibleState,
  ): void {
    const trackIds = new Set(tracks.map((track) => track.id))
    for (const [id, channel] of this.channels) {
      if (trackIds.has(id)) continue

      channel.remove()
      this.channels.delete(id)
    }

    for (const track of tracks) {
      let channel = this.channels.get(track.id)
      const sample = this.samples.get(track.sampleUrl)

      if (!sample) this.loadInBackground(track.sampleUrl)

      if (!channel) {
        if (!sample) continue

        channel = new TrackChannel(context, sample, reverb, master)
        this.channels.set(track.id, channel)
      } else if (sample) {
        // Until the new sample is there, the track keeps playing its old one
        channel.sample = sample
      } else if (this.failedSamples.has(track.sampleUrl)) {
        // Silent, like a track without a sample. A new channel gets all settings back from the track
        channel.remove()
        this.channels.delete(track.id)
        continue
      }

      channel.update(track, tempo, isAudible(track, soloedTrackIds))
    }
  }

  private async load(context: AudioContext): Promise<void> {
    // Channels are created as soon as their sample is there, and they need the crusher
    await this.loadOnce(bitcrusherUrl, () => context.audioWorklet.addModule(bitcrusherUrl))
    this.crusherLoaded = true

    const urls = (this.state?.tracks ?? []).map((track) => track.sampleUrl).filter(Boolean)
    // A sample that can't be loaded only silences its own track
    await Promise.all(
      urls.map((url) => this.loadSample(url).catch(() => this.failedSamples.add(url))),
    )
  }

  /** Loads a sample that a track switched to while playing, and gives it to the track once it is there. */
  private loadInBackground(url: string): void {
    if (!url || this.failedSamples.has(url) || this.loads.has(url)) return

    const updateTracks = () => {
      // Before that, `start` brings the tracks up to date when it is ready
      if (this.output && this.state && this.crusherLoaded) {
        this.updateChannels(this.output, this.state)
      }
    }

    this.loadSample(url).then(updateTracks, () => {
      this.failedSamples.add(url)
      updateTracks()
    })
  }

  private loadOnce(url: string, load: () => Promise<void>): Promise<void> {
    const existing = this.loads.get(url)
    if (existing) return existing

    const loading = load().catch((error: unknown) => {
      // Try again on the next start
      this.loads.delete(url)
      throw error
    })
    this.loads.set(url, loading)

    return loading
  }
}

function createAnalyser(context: AudioContext): AnalyserNode {
  const analyser = context.createAnalyser()
  analyser.fftSize = MEASURED_SAMPLES
  return analyser
}

function isAudible(track: Track, soloedTrackIds: string[]): boolean {
  return soloedTrackIds.length > 0 ? soloedTrackIds.includes(track.id) : !track.muted
}

/** Decoded without an `AudioContext`, which browsers only allow after a click. */
async function fetchSample(url: string): Promise<AudioBuffer> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`Could not load sample from "${url}"`)
  }

  // Any context can decode. The sample rate is only that of the decoded buffer: playing converts it
  const decoder = new OfflineAudioContext(1, 1, 44_100)
  return decoder.decodeAudioData(await response.arrayBuffer())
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
