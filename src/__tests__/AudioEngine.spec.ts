import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChokeGroup } from '@/domain/choke-groups.enum.ts'
import { createGroovebox } from '@/domain/create.ts'
import type { PerformanceButton } from '@/domain/groovebox-state.interface.ts'
import { makeupGainDb, toDb, toLinear } from '@/audio/compression.ts'
import {
  FakeAudioContext,
  type FakeDelay,
  type FakeFilter,
  FakeGain,
  type FakeNode,
  installFakeWebAudio,
  isHeard,
} from './fakeWebAudio'
import {
  DELAY_SKIP_MARGIN_SECONDS,
  GLIDE_SETTLE_SECONDS,
  delayTailSeconds,
} from '@/audio/TrackChannel.ts'

type Engine = (typeof import('@/audio/AudioEngine.ts'))['audioEngine']

async function openEngine(): Promise<Engine> {
  vi.resetModules()
  const { audioEngine } = await import('@/audio/AudioEngine.ts')
  audioEngine.update({
    ...createGroovebox(),
    soloedTrackIds: [],
    thrownTrackId: null,
    heldButtons: [],
  })
  return audioEngine
}

/** Whether a path of connections leads from `from` to `target`. */
function reaches(from: FakeNode, target: FakeNode, visited = new Set<FakeNode>()): boolean {
  if (from === target) return true
  if (visited.has(from)) return false
  visited.add(from)
  return from.outputs.some((output) => reaches(output, target, visited))
}

/** Where the kick and, through the pump, the other tracks and the reverb come together. */
function musicOf(context: FakeAudioContext): FakeNode {
  return context.convolvers[0]!.outputs[0]!.outputs[0]!
}

beforeEach(() => installFakeWebAudio())
afterEach(() => vi.unstubAllGlobals())

describe('changing a sample', () => {
  const NEW_URL = '/samples/house/HS_KCK_Round_01.flac'

  /** Starts the engine with the starting groove, and gives a way to change the kick's sample. */
  async function openPlaying() {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const { sampleLibrary } = await import('@/audio/SampleLibrary.ts')
    const state = createGroovebox()
    const audible = () => ({ ...state, soloedTrackIds: [], thrownTrackId: null, heldButtons: [] })
    audioEngine.update(audible())
    await audioEngine.start()
    const kick = state.tracks[0]!
    const hit = (time: number) =>
      audioEngine.playSample({
        trackId: kick.id,
        chokeGroup: null,
        time,
        velocity: 1,
        pitch: 0,
        tempo: 90,
        presetTempo: null,
        attack: 2,
        hold: 0,
        decay: 2_000,
      })
    const lastBuffer = () => FakeAudioContext.current.sources.slice(-1)[0]!.buffer
    const changeKick = (url: string) => {
      kick.sampleUrl = url
      audioEngine.update(audible())
    }
    return { engine: audioEngine, sampleLibrary, state, kick, hit, lastBuffer, changeKick }
  }

  it('plays the old sample until the new one has loaded, then the new one, on the same channel', async () => {
    const { sampleLibrary, kick, hit, lastBuffer, changeKick } = await openPlaying()
    const oldBuffer = await sampleLibrary.load(kick.sampleUrl)
    const crushers = FakeAudioContext.current.crushers.length
    let finish!: () => void
    vi.mocked(fetch).mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (finish = resolve))
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as Response
    })

    changeKick(NEW_URL)
    hit(1)
    expect(lastBuffer()).toBe(oldBuffer)

    finish()
    await vi.waitFor(async () => {
      hit(2)
      expect(lastBuffer()).toBe(await sampleLibrary.load(NEW_URL))
    })
    expect(lastBuffer()).not.toBe(oldBuffer)
    expect(FakeAudioContext.current.crushers).toHaveLength(crushers)
  })

  it('leaves a track silent when its sample cannot be loaded, while the others play', async () => {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    const [kick, snare] = state.tracks
    vi.mocked(fetch).mockImplementation(async (url) =>
      url === kick!.sampleUrl
        ? ({ ok: false } as Response)
        : ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as Response),
    )
    audioEngine.update({ ...state, soloedTrackIds: [], thrownTrackId: null, heldButtons: [] })

    await expect(audioEngine.start()).resolves.toBe(true)
    const hit = (trackId: string) =>
      audioEngine.playSample({
        trackId,
        chokeGroup: null,
        time: 1,
        velocity: 1,
        pitch: 0,
        tempo: 90,
        presetTempo: null,
        attack: 2,
        hold: 0,
        decay: 2_000,
      })

    expect(() => hit(kick!.id)).not.toThrow()
    expect(FakeAudioContext.current.sources).toHaveLength(0)
    hit(snare!.id)
    expect(FakeAudioContext.current.sources).toHaveLength(1)
  })

  it('leaves a track silent when a changed sample cannot be loaded', async () => {
    const { hit, changeKick } = await openPlaying()
    const sources = () => FakeAudioContext.current.sources.length
    hit(1)
    expect(sources()).toBe(1)
    vi.mocked(fetch).mockImplementation(async () => ({ ok: false }) as Response)

    changeKick('/samples/house/missing.flac')

    // Not the old sample either: that only plays while the new one is still loading
    await vi.waitFor(() => {
      const before = sources()
      hit(2)
      expect(sources()).toBe(before)
    })
  })

  it('plays a track whose sample failed on start once the display loads it, without another update', async () => {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const { sampleLibrary } = await import('@/audio/SampleLibrary.ts')
    const state = createGroovebox()
    const kick = state.tracks[0]!
    const fetched = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (url) =>
      url === kick.sampleUrl ? ({ ok: false } as Response) : fetched(url),
    )
    audioEngine.update({ ...state, soloedTrackIds: [], thrownTrackId: null, heldButtons: [] })
    await audioEngine.start()
    const hit = () =>
      audioEngine.playSample({
        trackId: kick.id,
        chokeGroup: null,
        time: 1,
        velocity: 1,
        pitch: 0,
        tempo: 90,
        presetTempo: null,
        attack: 2,
        hold: 0,
        decay: 2_000,
      })
    hit()
    expect(FakeAudioContext.current.sources).toHaveLength(0)
    vi.mocked(fetch).mockImplementation(fetched)

    const sample = await sampleLibrary.load(kick.sampleUrl)

    hit()
    expect(FakeAudioContext.current.sources).toHaveLength(1)
    expect(FakeAudioContext.current.sources[0]!.buffer).toBe(sample)
  })

  it('keeps the channel of a track whose sample becomes empty', async () => {
    const { sampleLibrary, kick, hit, lastBuffer, changeKick } = await openPlaying()
    const oldBuffer = await sampleLibrary.load(kick.sampleUrl)

    changeKick('')
    hit(1)

    expect(lastBuffer()).toBe(oldBuffer)
  })
})

describe('the compressor', () => {
  it('gets the knee that the compression curve is drawn with', async () => {
    const engine = await openEngine()

    await engine.start()

    expect(FakeAudioContext.current.compressor.knee.value).toBe(30)
  })
})

describe('the make-up gain', () => {
  async function openCompressor() {
    const engine = await openEngine()
    await engine.start()

    const context = FakeAudioContext.current
    const { compressor, gains, analysers } = context
    const makeup = gains.find((gain) => compressor.outputs.includes(gain))!
    const after = analysers.find((analyser) => makeup.outputs.includes(analyser))!

    return { engine, context, compressor, makeup, after }
  }

  function compress(
    engine: Engine,
    compression: Partial<ReturnType<typeof createGroovebox>['compression']>,
  ) {
    const state = createGroovebox()
    engine.update({
      ...state,
      soloedTrackIds: [],
      thrownTrackId: null,
      heldButtons: [],
      compression: { ...state.compression, ...compression },
    })
  }

  it('sits right behind the compressor, in front of the speakers and the after measurement', async () => {
    const { context, compressor, makeup, after } = await openCompressor()

    expect(compressor.outputs).toEqual([makeup])
    expect(makeup.outputs).toEqual(expect.arrayContaining([context.destination, after]))
    expect(makeup.outputs).toHaveLength(2)
  })

  it('cancels the automatic gain at the defaults', async () => {
    const { makeup } = await openCompressor()
    const { threshold, ratio } = createGroovebox().compression

    expect(makeup.gain.value).toBeCloseTo(toLinear(-makeupGainDb(threshold, ratio)), 10)
  })

  it('turns the sound down by about 11.45 dB at -40 dB and 9x with make-up 0', async () => {
    const { engine, makeup } = await openCompressor()

    compress(engine, { threshold: -40, ratio: 9, makeup: 0 })

    expect(toDb(makeup.gain.value)).toBeCloseTo(-11.45, 1)
  })

  it('adds the make-up knob on top of the cancelled automatic gain', async () => {
    const { engine, makeup } = await openCompressor()

    compress(engine, { threshold: -40, ratio: 9, makeup: 6 })

    expect(toDb(makeup.gain.value)).toBeCloseTo(6 - makeupGainDb(-40, 9), 10)
  })

  it('follows a change of the make-up alone', async () => {
    const { engine, makeup } = await openCompressor()
    const { threshold, ratio } = createGroovebox().compression

    compress(engine, { makeup: 12 })

    expect(toDb(makeup.gain.value)).toBeCloseTo(12 - makeupGainDb(threshold, ratio), 10)
  })

  it('follows a change of the threshold alone', async () => {
    const { engine, makeup } = await openCompressor()
    const { ratio } = createGroovebox().compression

    compress(engine, { threshold: -30 })

    expect(toDb(makeup.gain.value)).toBeCloseTo(-makeupGainDb(-30, ratio), 10)
  })

  it('does not give the make-up to the compressor itself', async () => {
    const { engine, compressor } = await openCompressor()

    compress(engine, { makeup: 6 })

    expect(compressor).not.toHaveProperty('makeup')
  })
})

describe('measuring the mix', () => {
  /** The nodes around the compressor, found by how they are connected. */
  async function openMix() {
    const engine = await openEngine()
    await engine.start()

    const context = FakeAudioContext.current
    const { compressor, gains, analysers, allDelays } = context
    const master = gains.find((gain) => gain.outputs.includes(compressor))!
    const makeup = gains.find((gain) => compressor.outputs.includes(gain))!
    const after = analysers.find((analyser) => makeup.outputs.includes(analyser))!
    const before = analysers.find((analyser) => analyser !== after)!
    const lookahead = allDelays.find((delay) => delay.outputs.includes(before))!

    return { engine, context, compressor, makeup, master, before, after, lookahead }
  }

  it('gives nothing before the first start, and creates no AudioContext', async () => {
    const engine = await openEngine()

    expect(engine.readMix()).toBeNull()
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('measures before through a delay of 6 ms, and after the make-up gain', async () => {
    const { context, makeup, master, before, after, lookahead } = await openMix()

    expect(context.analysers).toHaveLength(2)
    expect(master.outputs).toContain(lookahead)
    expect(lookahead.delayTime.value).toBe(0.006)
    expect(lookahead.outputs).toEqual([before])
    expect(makeup.outputs).toContain(after)
  })

  it('does not change what you hear', async () => {
    const { context, compressor, makeup, master, before, after, lookahead } = await openMix()

    expect([before, after, lookahead].some((node) => isHeard(node))).toBe(false)
    expect(master.outputs).toEqual(expect.arrayContaining([compressor, lookahead]))
    expect(master.outputs).toHaveLength(2)
    expect(makeup.outputs).toContain(context.destination)
  })

  it('gives the latest samples before and after, with the sample rate and the time', async () => {
    const { engine, context, before, after } = await openMix()
    before.level = 0.5
    after.level = 0.25
    context.currentTime = 3

    const mix = engine.readMix()!

    expect(mix).toMatchObject({ sampleRate: context.sampleRate, time: 3 })
    expect(mix.before).toHaveLength(before.fftSize)
    expect(mix.after).toHaveLength(after.fftSize)
    expect(mix.before.every((sample) => sample === 0.5)).toBe(true)
    expect(mix.after.every((sample) => sample === 0.25)).toBe(true)
  })

  it('fills the same two arrays on every read, so it makes no garbage', async () => {
    const { engine, before, after } = await openMix()
    before.level = 0.5
    after.level = 0.25
    const first = engine.readMix()!

    before.level = 0.125
    after.level = 0.375
    const second = engine.readMix()!

    expect(second.before).toBe(first.before)
    expect(second.after).toBe(first.after)
    expect(second.before.every((sample) => sample === 0.125)).toBe(true)
    expect(second.after.every((sample) => sample === 0.375)).toBe(true)
  })
})

describe('the output latency', () => {
  async function started() {
    const engine = await openEngine()
    await engine.start()
    return { engine, context: FakeAudioContext.current }
  }

  it('is 0 before the first start, and creates no AudioContext', async () => {
    const engine = await openEngine()

    expect(engine.outputLatency).toBe(0)
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('is what the browser reports at the moment it is asked', async () => {
    const { engine, context } = await started()

    context.outputLatency = 0.25
    expect(engine.outputLatency).toBe(0.25)
    context.outputLatency = 0.03
    expect(engine.outputLatency).toBe(0.03)
  })

  it('is 0 when the browser does not report it', async () => {
    const { engine, context } = await started()

    Reflect.deleteProperty(context, 'outputLatency')

    expect(engine.outputLatency).toBe(0)
  })

  it('is at most 1 second', async () => {
    const { engine, context } = await started()

    context.outputLatency = 30

    expect(engine.outputLatency).toBe(1)
  })
})

describe('the DJ filter', () => {
  const SETTLE_MS = GLIDE_SETTLE_SECONDS * 1000

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** A real sample rate, so that half of it doesn't limit the cutoffs. */
  class FullRate extends FakeAudioContext {
    override readonly sampleRate: number = 48_000
  }

  async function openFilter({ context: Context = FullRate, saved = 0 } = {}) {
    vi.stubGlobal('AudioContext', Context)
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    const set = (djFilter: number) =>
      audioEngine.update({
        ...state,
        master: { ...state.master, djFilter },
        soloedTrackIds: [],
        thrownTrackId: null,
        heldButtons: [],
      })
    set(saved)
    await audioEngine.start()

    const context = FakeAudioContext.current
    const { compressor, analysers, allDelays } = context
    const lookahead = allDelays.find((delay) => delay.outputs.includes(analysers[0]!))!
    /** What the filter takes in. Without wobble and tape stop, two steps behind the music. */
    const mix = musicOf(context).outputs[0]!.outputs[0]!
    const lowpass = () => mix.outputs[0] as FakeFilter
    const highpass = () => lowpass().outputs[0] as FakeFilter
    const straight = [compressor, lookahead]
    return { context, set, mix, lowpass, highpass, straight }
  }

  it('is not in the path at 0', async () => {
    const { mix, straight } = await openFilter()

    expect(mix.outputs).toEqual(straight)
  })

  it('takes away the highs to the left, with the lowpass only', async () => {
    const { set, lowpass, highpass } = await openFilter()

    set(-0.5)
    expect(lowpass().type).toBe('lowpass')
    expect(lowpass().frequency.value).toBeCloseTo(Math.sqrt(20_000 * 100))
    expect(highpass().frequency.value).toBe(20)

    set(-1)
    expect(lowpass().frequency.value).toBeCloseTo(100)
    expect(highpass().frequency.value).toBe(20)
  })

  it('takes away the lows to the right, with the highpass only', async () => {
    const { set, lowpass, highpass } = await openFilter()

    set(0.5)
    expect(highpass().type).toBe('highpass')
    expect(highpass().frequency.value).toBeCloseTo(Math.sqrt(20 * 5_000))
    expect(lowpass().frequency.value).toBe(20_000)

    set(1)
    expect(highpass().frequency.value).toBeCloseTo(5_000)
    expect(lowpass().frequency.value).toBe(20_000)
  })

  it('keeps both cutoffs at or below half the sample rate', async () => {
    // The fake context samples at 100 Hz
    const { set, lowpass, highpass } = await openFilter({ context: FakeAudioContext as never })

    set(1)

    expect(lowpass().frequency.value).toBe(50)
    expect(highpass().frequency.value).toBe(50)
  })

  it('glides to its value from its open end', async () => {
    const { set, lowpass } = await openFilter()

    set(-1)

    expect(lowpass().frequency.events.map((event) => event.method)).toEqual(['setTargetAtTime'])
  })

  it('sits in front of the compressor and the before measurement', async () => {
    const { set, mix, lowpass, highpass, straight } = await openFilter()

    set(-0.5)

    expect(mix.outputs).toEqual([lowpass()])
    expect(highpass().outputs).toEqual(straight)
  })

  it('is wired out only after the glide back to 0 has settled', async () => {
    const { set, mix, lowpass, highpass, straight } = await openFilter()
    set(-0.5)
    const [low, high] = [lowpass(), highpass()]

    set(0)
    expect(low.frequency.value).toBe(20_000)
    vi.advanceTimersByTime(SETTLE_MS - 1)
    expect(mix.outputs).toEqual([low])

    vi.advanceTimersByTime(1)
    expect(mix.outputs).toEqual(straight)
    expect(low.outputs).toEqual([])
    expect(high.outputs).toEqual([])
  })

  it('stays in when the knob is turned again before that', async () => {
    const { set, mix, lowpass } = await openFilter()
    set(-0.5)
    const low = lowpass()

    set(0)
    vi.advanceTimersByTime(SETTLE_MS / 2)
    set(0.5)
    vi.advanceTimersByTime(SETTLE_MS * 10)

    expect(mix.outputs).toEqual([low])
  })

  it('leaves the wiring alone while it stays in the path', async () => {
    const { set, mix, lowpass, highpass } = await openFilter()
    set(-0.5)
    const nodes = [mix, lowpass(), highpass()]
    const disconnects = nodes.map((node) => vi.spyOn(node, 'disconnect'))
    const connects = nodes.map((node) => vi.spyOn(node, 'connect'))

    set(-0.6)
    set(0.5)
    set(0)
    vi.advanceTimersByTime(SETTLE_MS / 2)
    set(0.3)
    vi.advanceTimersByTime(SETTLE_MS * 10)

    for (const spy of [...disconnects, ...connects]) expect(spy).not.toHaveBeenCalled()
  })

  it('comes back with the same filters', async () => {
    const { context, set, lowpass } = await openFilter()
    set(-0.5)
    const low = lowpass()
    const filters = context.filters.length

    set(0)
    vi.advanceTimersByTime(SETTLE_MS)
    set(0.5)

    expect(lowpass()).toBe(low)
    expect(context.filters).toHaveLength(filters)
  })

  it('is in from the start with a saved value', async () => {
    const { lowpass, highpass, straight } = await openFilter({ saved: -1 })

    expect(lowpass().frequency.value).toBeCloseTo(100)
    expect(highpass().outputs).toEqual(straight)
  })
})

describe('the crackle', () => {
  async function openCrackle(crackle = 0.4) {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    const update = (master: Partial<typeof state.master>, soloedTrackIds: string[] = []) => {
      Object.assign(state.master, master)
      audioEngine.update({ ...state, soloedTrackIds, thrownTrackId: null, heldButtons: [] })
    }
    update({ crackle })

    /** The loops that were started: only the crackle loops. */
    const loops = () => (FakeAudioContext.instances[0]?.sources ?? []).filter(({ loop }) => loop)
    /** The loops that were not told to stop. */
    const running = () => loops().filter(({ stoppedAt }) => stoppedAt === null)
    const gainOf = (source: FakeNode) => (source.outputs[0] as FakeGain).gain
    return { engine: audioEngine, state, update, loops, running, gainOf }
  }

  it('starts with Play, at the level of the knob', async () => {
    const { engine, loops, running, gainOf } = await openCrackle(0.4)
    expect(loops()).toHaveLength(0)

    await engine.start()

    expect(running()).toHaveLength(1)
    expect(running()[0]!.startedAt).not.toBeNull()
    expect(isHeard(running()[0]!)).toBe(true)
    // From silence, so that it doesn't click
    expect(gainOf(running()[0]!).events).toEqual([
      { method: 'setTargetAtTime', value: 0.4, time: 0 },
    ])
  })

  it('plays nothing with the knob at 0', async () => {
    const { engine, loops } = await openCrackle(0)

    await engine.start()

    expect(loops()).toHaveLength(0)
  })

  it('starts and stops with the knob during playback', async () => {
    const { engine, update, loops, running, gainOf } = await openCrackle(0)
    await engine.start()

    update({ crackle: 0.2 })
    expect(running()).toHaveLength(1)

    update({ crackle: 0.6 })
    expect(loops()).toHaveLength(1)
    expect(gainOf(loops()[0]!).value).toBe(0.6)

    update({ crackle: 0 })
    expect(running()).toHaveLength(0)
    expect(gainOf(loops()[0]!).value).toBe(0)
  })

  it('stays off when the knob is turned without playback', async () => {
    const { engine, update, running } = await openCrackle(0)
    await engine.start()
    engine.stop()

    update({ crackle: 0.5 })

    expect(running()).toHaveLength(0)
  })

  it('fades out on Stop, and only then ends', async () => {
    const { engine, loops, gainOf } = await openCrackle()
    await engine.start()
    FakeAudioContext.current.currentTime = 3

    engine.stop()

    const [loop] = loops()
    expect(gainOf(loop!).events.slice(-1)).toEqual([
      { method: 'setTargetAtTime', value: 0, time: 3 },
    ])
    expect(loop!.stoppedAt).toBeCloseTo(3 + GLIDE_SETTLE_SECONDS)
  })

  it('starts once on Play after Stop, with the same loop', async () => {
    const { engine, loops, running } = await openCrackle()
    await engine.start()
    engine.stop()

    await engine.start()

    expect(running()).toHaveLength(1)
    expect(loops()).toHaveLength(2)
    expect(loops()[1]!.buffer).toBe(loops()[0]!.buffer)
  })

  it('does not start for a Play that was stopped before it was ready', async () => {
    const { engine, loops } = await openCrackle()

    const starting = engine.start()
    engine.stop()

    expect(await starting).toBe(false)
    expect(loops()).toHaveLength(0)
  })

  it('goes through the DJ filter to the compressor', async () => {
    const { engine, update, running } = await openCrackle()
    await engine.start()
    const { compressor, filters } = FakeAudioContext.current
    const trackFilters = filters.length

    update({ djFilter: -0.5 })

    const [lowpass, highpass] = filters.slice(trackFilters)
    const gain = running()[0]!.outputs[0]!
    expect(reaches(gain, lowpass!)).toBe(true)
    expect(reaches(highpass!, compressor)).toBe(true)
    // Not around it either
    lowpass!.disconnect()
    expect(reaches(gain, compressor)).toBe(false)
  })

  it('stays on when a track is soloed', async () => {
    const { engine, state, update, running } = await openCrackle()
    await engine.start()

    update({}, [state.tracks[0]!.id])

    expect(running()).toHaveLength(1)
    expect(isHeard(running()[0]!)).toBe(true)
  })
})

describe('the wobble', () => {
  const SETTLE_MS = GLIDE_SETTLE_SECONDS * 1000

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  async function openWobble(saved = 0) {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    const set = (wobble: number) =>
      audioEngine.update({
        ...state,
        master: { ...state.master, crackle: 0.5, wobble },
        soloedTrackIds: [],
        thrownTrackId: null,
        heldButtons: [],
      })
    set(saved)
    await audioEngine.start()

    const context = FakeAudioContext.current
    const { gains, oscillators } = context
    /** Where tracks and reverb come together. */
    const music = musicOf(context)
    /** What goes into the compressor when the DJ filter is at neutral. */
    const mix = gains.find((gain) => gain.outputs.includes(context.compressor))!
    /** Where the crackle joins them. */
    const master = gains.find((gain) => gain.outputs.includes(mix))!
    const delay = () => music.outputs[0] as FakeDelay
    /** The oscillators that move the delay, with their depth in seconds. */
    const drifts = () =>
      oscillators
        .filter(({ running }) => running)
        .map((oscillator) => {
          const depth = oscillator.outputs[0] as FakeGain
          expect(depth.modulates).toEqual([delay().delayTime])
          return { hz: oscillator.frequency.value, depth: depth.gain.value }
        })
    return { context, set, music, master, delay, drifts }
  }

  it('is not in the path at 0, and runs nothing', async () => {
    const { context, music, master } = await openWobble()

    expect(music.outputs).toEqual([master])
    expect(context.oscillators).toHaveLength(0)
  })

  it('bends the tracks and the reverb', async () => {
    const { set, music, master, delay } = await openWobble()

    set(0.5)

    expect(music.outputs).toHaveLength(1)
    expect(delay().outputs).toEqual([master])
  })

  it.each([0.01, 0.5, 1])('keeps the delay time above 0 and under 10 ms at %d', async (value) => {
    const { set, delay, drifts } = await openWobble()

    set(value)

    const base = delay().delayTime.value
    const depth = drifts().reduce((sum, drift) => sum + drift.depth, 0)
    expect(depth).toBeGreaterThan(0)
    expect(base).toBeGreaterThan(depth)
    expect(base + depth).toBeLessThan(0.01)
    expect(base + depth).toBeLessThanOrEqual(delay().maxDelayTime)
  })

  it('drifts slowly by about 1% at full, with a much smaller flutter on top', async () => {
    const { set, drifts } = await openWobble()

    set(1)

    // How fast the delay time changes is how much the pitch changes
    const [slow, fast] = drifts().map(({ hz, depth }) => ({ hz, bend: 2 * Math.PI * hz * depth }))
    expect(slow!.hz).toBe(0.5)
    expect(slow!.bend).toBeCloseTo(0.01, 4)
    expect(fast!.hz).toBe(6)
    expect(fast!.bend).toBeGreaterThan(0)
    expect(fast!.bend).toBeLessThan(slow!.bend / 4)
  })

  it('comes in at a delay of 0, and glides from there', async () => {
    const { set, delay } = await openWobble()

    set(1)

    expect(delay().delayTime.events.map(({ method }) => method)).toEqual(['setTargetAtTime'])
  })

  it('is wired out only after the glide back to 0 has settled, and stops its oscillators', async () => {
    const { set, music, master, delay, drifts } = await openWobble()
    set(1)
    const wobbling = delay()

    set(0)
    expect(wobbling.delayTime.value).toBe(0)
    vi.advanceTimersByTime(SETTLE_MS - 1)
    expect(music.outputs).toEqual([wobbling])

    vi.advanceTimersByTime(1)
    expect(music.outputs).toEqual([master])
    expect(wobbling.outputs).toEqual([])
    expect(drifts()).toEqual([])
  })

  it('stays in, untouched, when the knob is turned up again before that', async () => {
    const { set, music, delay, drifts } = await openWobble()
    set(1)
    const wobbling = delay()
    const disconnect = vi.spyOn(music, 'disconnect')

    set(0)
    vi.advanceTimersByTime(SETTLE_MS / 2)
    set(0.5)
    vi.advanceTimersByTime(SETTLE_MS * 10)

    expect(music.outputs).toEqual([wobbling])
    expect(disconnect).not.toHaveBeenCalled()
    expect(drifts()).toHaveLength(2)
  })

  it('comes back after it was wired out', async () => {
    const { set, master, delay, drifts } = await openWobble()
    set(1)
    set(0)
    vi.advanceTimersByTime(SETTLE_MS)

    set(0.5)

    expect(delay().outputs).toEqual([master])
    expect(drifts()).toHaveLength(2)
  })

  it('is in from the start with a saved value', async () => {
    const { master, delay } = await openWobble(0.5)

    expect(delay().outputs).toEqual([master])
  })

  it('leaves the crackle alone', async () => {
    const { context, set, delay } = await openWobble()
    set(1)
    const crackle = context.sources.find(({ loop }) => loop)!

    expect(reaches(crackle, delay())).toBe(false)
    expect(reaches(crackle, context.compressor)).toBe(true)
  })
})

describe('the pump', () => {
  async function openPump(pump = 0.8) {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    let soloedTrackIds: string[] = []
    const update = () =>
      audioEngine.update({ ...state, soloedTrackIds, thrownTrackId: null, heldButtons: [] })
    const set = (amount: number) => {
      state.master.pump = amount
      update()
    }
    set(pump)
    await audioEngine.start()

    const context = FakeAudioContext.current
    const [kick, snare] = state.tracks
    /** What the other tracks and the reverb go through. */
    const duck = context.convolvers[0]!.outputs[0] as FakeGain
    const play = (trackId: string, time: number, { velocity = 1, tempo = 120 } = {}) =>
      audioEngine.playSample({
        trackId,
        chokeGroup: null,
        time,
        velocity,
        pitch: 0,
        tempo,
        presetTempo: null,
        attack: 2,
        hold: 0,
        decay: 2_000,
      })
    const solo = (trackId: string) => {
      soloedTrackIds = [trackId]
      update()
    }
    return {
      engine: audioEngine,
      context,
      duck,
      kick: kick!,
      snare: snare!,
      state,
      play,
      set,
      update,
      solo,
    }
  }

  /** The levels that the duck is sent to, and when. */
  const moves = (duck: FakeGain) => duck.gain.events.map(({ value, time }) => ({ value, time }))

  it('takes in the reverb and every track but the kick, which goes around it', async () => {
    const { context, duck, kick, snare, state, play } = await openPump()
    const music = musicOf(context)
    play(kick.id, 1)
    play(snare.id, 1)
    const [kickSource, snareSource] = context.sources

    const direct = context.gains.filter((gain) => gain !== duck && gain.outputs.includes(music))

    expect(context.convolvers[0]!.outputs).toEqual([duck])
    expect(duck.outputs).toEqual([music])
    expect(direct).toHaveLength(1)
    expect(reaches(kickSource!, direct[0]!)).toBe(true)
    expect(reaches(snareSource!, direct[0]!)).toBe(false)
    expect(context.gains.filter((gain) => gain.outputs.includes(duck))).toHaveLength(
      state.tracks.length - 1,
    )
  })

  it.each([
    { pump: 0.8, velocity: 1, level: 0.2 },
    { pump: 0.8, velocity: 0.5, level: 0.6 },
    { pump: 1, velocity: 2, level: 0 },
    { pump: 1, velocity: -1, level: 1 },
  ])(
    'dips to $level for a pump of $pump and a velocity of $velocity',
    async ({ pump, velocity, level }) => {
      const { duck, kick, play } = await openPump(pump)

      play(kick.id, 3, { velocity })

      const [dip, recovery] = moves(duck)
      expect(dip!.time).toBe(3)
      expect(dip!.value).toBeCloseTo(level)
      // Back up from shortly after the hit
      expect(recovery!.value).toBe(1)
      expect(recovery!.time).toBeGreaterThan(3)
      expect(recovery!.time).toBeLessThan(3.05)
    },
  )

  it('is not triggered by another track', async () => {
    const { duck, snare, play } = await openPump()

    play(snare.id, 1)

    expect(duck.gain.events).toEqual([])
  })

  it.each([
    { tempo: 60, quarter: 1 },
    { tempo: 150, quarter: 0.4 },
  ])('comes back within a quarter note at $tempo bpm', async ({ tempo, quarter }) => {
    const { duck, kick, play } = await openPump()
    const target = vi.spyOn(duck.gain, 'setTargetAtTime')

    play(kick.id, 1, { tempo })

    const [, , dipConstant] = target.mock.calls[0]!
    const [, , recoveryConstant] = target.mock.calls[1]!
    expect(dipConstant).toBeLessThan(0.01)
    expect(recoveryConstant).toBeCloseTo(quarter / 5)
  })

  it('goes on while the kick is muted', async () => {
    const { duck, kick, play, update } = await openPump()
    kick.muted = true
    update()

    play(kick.id, 1)

    expect(duck.gain.events).toHaveLength(2)
  })

  it('goes on while a solo silences the kick', async () => {
    const { duck, kick, snare, play, solo } = await openPump()
    solo(snare.id)

    play(kick.id, 1)

    expect(duck.gain.events).toHaveLength(2)
  })

  it('schedules nothing at 0, and leaves a dip under way to recover', async () => {
    const { duck, kick, play, set } = await openPump(0)

    play(kick.id, 1)
    expect(duck.gain.events).toEqual([])

    set(0.5)
    play(kick.id, 2)
    const underWay = moves(duck)
    set(0)
    play(kick.id, 3)

    expect(underWay).toHaveLength(2)
    expect(moves(duck)).toEqual(underWay)
  })

  it('cancels the dips to come on Stop, and goes back to 1', async () => {
    const { engine, context, duck, kick, play } = await openPump()
    play(kick.id, 1)
    play(kick.id, 2)
    context.currentTime = 1.5

    engine.stop()

    expect(moves(duck).filter(({ time }) => time >= 1.5)).toEqual([{ value: 1, time: 1.5 }])
  })
})

describe('throwing a track into the echo', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  async function openThrow() {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = { ...createGroovebox(), soloedTrackIds: [], heldButtons: [], tempo: 120 }
    let thrownTrackId: string | null = null
    const update = () => audioEngine.update({ ...state, thrownTrackId })
    update()
    await audioEngine.start()

    const context = FakeAudioContext.current
    const trackDelays = context.delays.length
    const [kick, snare] = state.tracks
    const throwTrack = (track: { id: string } | null) => {
      thrownTrackId = track?.id ?? null
      update()
    }
    const play = (track: { id: string }) => {
      audioEngine.playSample({
        trackId: track.id,
        chokeGroup: null,
        time: context.currentTime,
        velocity: 1,
        pitch: 0,
        tempo: state.tempo,
        presetTempo: null,
        attack: 2,
        hold: 0,
        decay: 2_000,
      })
      // The hit's own envelope starts at 0: what matters here is where its channel leads
      return context.sources[context.sources.length - 1]!.outputs[0]!.outputs[0]!
    }
    return {
      engine: audioEngine,
      context,
      state,
      kick: kick!,
      snare: snare!,
      update,
      throwTrack,
      play,
      /** The shared echoes made so far. */
      echoes: () => context.delays.slice(trackDelays),
      settle: () => vi.advanceTimersByTime(GLIDE_SETTLE_SECONDS * 1000),
    }
  }

  /** Until the echo has died away, counted from the moment the button is let go. */
  const tailMs = (echo: FakeDelay) =>
    (delayTailSeconds(echo.feedback.gain.value, echo.delayTime.value) + DELAY_SKIP_MARGIN_SECONDS) *
    1000

  /** Whether sound gets from `from` to `target` without passing a closed gain. */
  function sends(from: FakeNode, target: FakeNode): boolean {
    if (from === target) return true
    if (from instanceof FakeGain && from.gain.value === 0) return false
    return from.outputs.some((output) => sends(output, target))
  }

  it('makes the echo only at the first throw', async () => {
    const { snare, throwTrack, echoes } = await openThrow()
    expect(echoes()).toEqual([])

    throwTrack(snare)
    expect(echoes()).toHaveLength(1)
  })

  it('sends only the thrown track, which also keeps sounding itself', async () => {
    const { context, kick, snare, throwTrack, play, echoes } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()

    expect(sends(play(snare), echo!)).toBe(true)
    expect(sends(play(kick), echo!)).toBe(false)
    throwTrack(null)
    expect(isHeard(play(snare))).toBe(true)
    // Into the pump, like the other tracks
    expect(echo!.outputs).toContain(context.convolvers[0]!.outputs[0])
  })

  it('sends nothing of a muted track', async () => {
    const { snare, throwTrack, play, echoes } = await openThrow()
    snare.muted = true
    throwTrack(snare)

    expect(sends(play(snare), echoes()[0]!)).toBe(false)
  })

  it('echoes every dotted eighth, and follows the tempo', async () => {
    const { state, snare, update, throwTrack, echoes } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()
    expect(echo!.delayTime.value).toBeCloseTo(0.375)
    // Set, not glided to: a gliding delay bends the pitch
    expect(echo!.delayTime.events).toEqual([])

    state.tempo = 40
    update()
    expect(echo!.delayTime.value).toBeCloseTo(1.125)
    expect(echo!.maxDelayTime).toBeGreaterThanOrEqual(1.125)
  })

  it('closes the send with a glide, and removes it after that', async () => {
    const { snare, throwTrack, play, echoes, settle } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()
    const hit = play(snare)

    throwTrack(null)
    expect(sends(hit, echo!)).toBe(false)
    expect(reaches(hit, echo!)).toBe(true)

    settle()
    expect(reaches(hit, echo!)).toBe(false)
  })

  it('does not cut off a throw when another track is thrown right after it', async () => {
    const { kick, snare, throwTrack, play, echoes, settle } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()
    const hit = play(snare)

    throwTrack(kick)
    // The first send is still gliding shut, into the same echo
    expect(echoes()).toEqual([echo])
    expect(reaches(hit, echo!)).toBe(true)
    settle()
    expect(sends(play(kick), echo!)).toBe(true)
  })

  it('is wired out only when its echoes have died away', async () => {
    const { context, snare, throwTrack, echoes } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()
    throwTrack(null)
    const ms = tailMs(echo!)

    vi.advanceTimersByTime(ms - 1)
    expect(reaches(echo!, context.destination)).toBe(true)

    vi.advanceTimersByTime(1)
    expect(reaches(echo!, context.destination)).toBe(false)
    expect(reaches(echo!.feedback, echo!)).toBe(false)

    throwTrack(snare)
    expect(echoes()).toHaveLength(2)
  })

  it('stays while a new throw comes before the echoes have died away', async () => {
    const { context, snare, throwTrack, echoes } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()
    throwTrack(null)
    vi.advanceTimersByTime(tailMs(echo!) / 2)

    throwTrack(snare)
    vi.advanceTimersByTime(tailMs(echo!) * 2)
    expect(echoes()).toEqual([echo])
    expect(reaches(echo!, context.destination)).toBe(true)
  })

  it('waits longer when the tempo drops while the echoes ring', async () => {
    const { context, state, snare, update, throwTrack, echoes } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()
    throwTrack(null)
    const before = tailMs(echo!)

    state.tempo = 60
    update()
    vi.advanceTimersByTime(before)
    expect(reaches(echo!, context.destination)).toBe(true)
    vi.advanceTimersByTime(tailMs(echo!) - before)
    expect(reaches(echo!, context.destination)).toBe(false)
  })

  it('rings out after Stop', async () => {
    const { engine, context, snare, throwTrack, echoes } = await openThrow()
    throwTrack(snare)
    engine.stop()

    expect(isHeard(echoes()[0]!)).toBe(true)
    expect(reaches(echoes()[0]!, context.destination)).toBe(true)
  })

  it('ends when the thrown track is removed', async () => {
    const { context, state, snare, update, throwTrack, echoes } = await openThrow()
    throwTrack(snare)
    const [echo] = echoes()

    state.tracks = state.tracks.filter((track) => track !== snare)
    update()
    vi.advanceTimersByTime(tailMs(echo!))

    expect(reaches(echo!, context.destination)).toBe(false)
  })
})

describe('the tape stop', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** Starts the engine at 120 BPM, where slowing down takes a second, with the clock at 10 s. */
  async function openTape(tempo = 120) {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = {
      ...createGroovebox(),
      tempo,
      soloedTrackIds: [],
      thrownTrackId: null,
      heldButtons: [] as PerformanceButton[],
    }
    state.master.crackle = 0.5
    const hold = (held: boolean) => {
      state.heldButtons = held ? ['tape'] : []
      audioEngine.update({ ...state })
    }
    hold(false)
    await audioEngine.start()

    const context = FakeAudioContext.current
    context.currentTime = 10
    const mix = context.gains.find((gain) => gain.outputs.includes(context.compressor))!
    /** Where the crackle joins the music. */
    const master = context.convolvers[0]!.outputs[0]!.outputs[0]!.outputs[0]!
    const pass = (seconds: number) => {
      context.currentTime += seconds
      vi.advanceTimersByTime(seconds * 1000)
    }
    /** The path of the slowing tape, and the undelayed path that the sound comes back through. */
    const nodes = () => {
      const delay = master.outputs.find((node) => node.kind === 'delay') as FakeDelay
      const back = master.outputs.find((node) => node.kind === 'gain') as FakeGain
      return { delay, back, tape: delay.outputs[0] as FakeGain }
    }
    return { engine: audioEngine, context, mix, master, hold, pass, nodes }
  }

  it('is not in the path when not in use', async () => {
    const { mix, master } = await openTape()

    expect(master.outputs).toEqual([mix])
  })

  it('slows everything down, the crackle and the reverb included', async () => {
    const { context, mix, hold, nodes } = await openTape()
    hold(true)
    const { delay, tape } = nodes()

    const crackle = context.sources.find(({ loop }) => loop)!
    expect(reaches(crackle, delay)).toBe(true)
    expect(reaches(context.convolvers[0]!, delay)).toBe(true)
    expect(tape.outputs).toEqual([mix])
  })

  it('goes from normal speed to a standstill in two quarter notes, right away', async () => {
    const { hold, nodes } = await openTape()
    hold(true)

    const [event] = nodes().delay.delayTime.events
    expect(event).toMatchObject({ method: 'setValueCurveAtTime', time: 10, duration: 1 })
    const curve = event!.curve!
    curve.forEach((value, i) => {
      const seconds = i / (curve.length - 1)
      expect(value).toBeCloseTo(seconds ** 2 / 2)
    })
  })

  it('fades out at the end, and only then sets the delay back to 0', async () => {
    const { hold, nodes } = await openTape()
    hold(true)
    const { delay, tape } = nodes()

    const [fade] = tape.gain.events
    expect(fade!.value).toBe(0)
    expect(fade!.time).toBeGreaterThan(10.5)
    expect(fade!.time).toBeLessThan(11)
    const reset = delay.delayTime.events[1]!
    expect(reset.value).toBe(0)
    expect(reset.time).toBeGreaterThan(11)
  })

  it('has room for the delay at the slowest tempo', async () => {
    const { hold, nodes } = await openTape(40)
    hold(true)
    const { delay } = nodes()

    const { curve, duration } = delay.delayTime.events[0]!
    expect(duration).toBe(3)
    expect(Math.max(...curve!)).toBeCloseTo(1.5)
    expect(Math.max(...curve!)).toBeLessThanOrEqual(delay.maxDelayTime)
  })

  it('stays silent on a beat while held', async () => {
    const { engine, hold, pass, nodes } = await openTape()
    hold(true)
    pass(2)

    engine.bringBackTape(12.1)

    expect(nodes().back.gain.value).toBe(0)
  })

  it('comes back at the beat after letting go, and is wired out after that', async () => {
    const { engine, mix, master, hold, pass, nodes } = await openTape()
    hold(true)
    pass(2)
    hold(false)
    const { back } = nodes()
    expect(back.gain.value).toBe(0)

    engine.bringBackTape(12.1)
    expect(back.outputs).toEqual([mix])
    expect(back.gain.value).toBe(1)
    // Open by the time itself
    expect(back.gain.events[0]!.time).toBeLessThan(12.1)
    expect(back.gain.events[0]!.time).toBeGreaterThan(12.05)

    pass(0.1)
    expect(master.outputs).not.toEqual([mix])
    pass(0.1)
    expect(master.outputs).toEqual([mix])
  })

  it('ignores later beats once the sound is on its way back', async () => {
    const { engine, hold, pass, nodes } = await openTape()
    hold(true)
    pass(2)
    hold(false)
    const { back } = nodes()

    engine.bringBackTape(12.1)
    engine.bringBackTape(12.6)

    expect(back.gain.events).toHaveLength(1)
  })

  it('does nothing on a beat when it was not used', async () => {
    const { engine, mix, master } = await openTape()

    engine.bringBackTape(10.1)

    expect(master.outputs).toEqual([mix])
  })

  it('fades out at once when let go before the standstill', async () => {
    const { hold, pass, nodes } = await openTape()
    hold(true)
    pass(0.3)
    hold(false)

    const { tape, back } = nodes()
    expect(tape.gain.events).toEqual([{ method: 'setTargetAtTime', value: 0, time: 10.3 }])
    expect(back.gain.value).toBe(0)
  })

  it('stays silent when pressed again before the sound is back, until the next beat after that', async () => {
    const { engine, hold, pass, nodes } = await openTape()
    hold(true)
    pass(2)
    hold(false)
    const { delay, back } = nodes()
    engine.bringBackTape(12.1)

    pass(0.02)
    hold(true)
    expect(back.gain.events).toEqual([])
    pass(1)
    // The same silence, not a new slow down
    expect(nodes().delay).toBe(delay)

    hold(false)
    engine.bringBackTape(13.1)
    expect(back.gain.events).toHaveLength(1)
  })

  it('slows down anew when pressed just after the sound is back', async () => {
    const { engine, context, hold, pass, nodes } = await openTape()
    hold(true)
    pass(2)
    hold(false)
    const first = nodes().delay
    engine.bringBackTape(12.1)

    pass(0.12)
    hold(true)
    pass(0.2)

    const { delay } = nodes()
    expect(delay).not.toBe(first)
    expect(first.outputs).toEqual([])
    expect(delay.delayTime.events[0]!.time).toBeCloseTo(12.12)
    expect(reaches(delay, context.compressor)).toBe(true)
  })

  it('keeps silent after Stop, also when the sound was about to come back', async () => {
    const { engine, hold, pass, nodes } = await openTape()
    hold(true)
    pass(2)
    hold(false)
    engine.bringBackTape(12.1)

    engine.stop()
    pass(1)

    expect(nodes().back.gain.events).toEqual([])
  })

  it('starts with sound on Play, and needs a new press', async () => {
    const { engine, mix, master, hold, pass } = await openTape()
    hold(true)
    pass(2)
    engine.stop()

    await engine.start()
    expect(master.outputs).toEqual([mix])

    hold(false)
    hold(true)
    expect(master.outputs).not.toEqual([mix])
  })

  it('does nothing when pressed while stopped', async () => {
    const { engine, mix, master, hold } = await openTape()
    engine.stop()

    hold(true)

    expect(master.outputs).toEqual([mix])
  })
})

describe('releasing a decaying hit', () => {
  /** Starts the engine with the starting groove, and gives a way to play a track's hit directly. */
  async function openPlaying() {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    audioEngine.update({ ...state, soloedTrackIds: [], thrownTrackId: null, heldButtons: [] })
    await audioEngine.start()
    const hit = (trackId: string, chokeGroup: ChokeGroup, time: number) =>
      audioEngine.playSample({
        trackId,
        chokeGroup,
        time,
        velocity: 1,
        pitch: 0,
        tempo: 90,
        presetTempo: null,
        attack: 2,
        hold: 0,
        decay: 200,
      })
    return { state, hit }
  }

  /** The nodes one hit plays through: source, envelope gain and release gain. */
  function voiceAt(index: number) {
    const source = FakeAudioContext.current.sources[index]!
    const envelope = source.outputs[0] as FakeGain
    const release = envelope.outputs[0] as FakeGain
    return { source, envelope, release }
  }

  it('fades the previous hit on the same track without touching its decay', async () => {
    const { state, hit } = await openPlaying()
    const kick = state.tracks[0]!

    hit(kick.id, ChokeGroup.None, 1)
    hit(kick.id, ChokeGroup.None, 1.125)

    const { source, envelope, release } = voiceAt(0)
    expect(envelope.gain.events).toContainEqual({
      method: 'exponentialRampToValueAtTime',
      value: 0.0001,
      time: expect.closeTo(1.202, 4),
    })
    expect(release.gain.events).toEqual([
      { method: 'setValueAtTime', value: 1, time: expect.closeTo(1.12) },
      { method: 'linearRampToValueAtTime', value: 0, time: 1.125 },
    ])
    expect(source.stoppedAt).toBe(1.125)
  })

  it('fades the open hat when a closed hat in its choke group cuts it off, without touching its decay', async () => {
    const { state, hit } = await openPlaying()
    const openHat = state.tracks.find((track) => track.type === 'openHat')!
    const closedHat = state.tracks.find((track) => track.type === 'closedHat')!
    expect(openHat.chokeGroup).toBe(closedHat.chokeGroup)

    hit(openHat.id, openHat.chokeGroup, 1)
    hit(closedHat.id, closedHat.chokeGroup, 1.125)

    const { source, envelope, release } = voiceAt(0)
    expect(envelope.gain.events).toContainEqual({
      method: 'exponentialRampToValueAtTime',
      value: 0.0001,
      time: expect.closeTo(1.202, 4),
    })
    expect(release.gain.events).toEqual([
      { method: 'setValueAtTime', value: 1, time: expect.closeTo(1.12) },
      { method: 'linearRampToValueAtTime', value: 0, time: 1.125 },
    ])
    expect(source.stoppedAt).toBe(1.125)
  })
})

describe('starting before there is a groovebox', () => {
  it('gets ready without loading samples, and plays once the groovebox arrives', async () => {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')

    expect(await audioEngine.start()).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
    expect(FakeAudioContext.current.filters).toHaveLength(0)

    audioEngine.update({
      ...createGroovebox(),
      soloedTrackIds: [],
      thrownTrackId: null,
      heldButtons: [],
    })
    await vi.waitFor(() => expect(FakeAudioContext.current.filters.length).toBeGreaterThan(0))
  })
})

describe('waking the context', () => {
  function startWithState(state: string) {
    class Paused extends FakeAudioContext {
      override state = state
    }
    vi.stubGlobal('AudioContext', Paused)
  }

  it.each(['interrupted', 'suspended'])('resumes a %s context when starting', async (state) => {
    startWithState(state)
    const engine = await openEngine()

    await engine.start()

    expect(FakeAudioContext.instances[0]!.state).toBe('running')
    expect(engine.isRunning).toBe(true)
  })

  it('is not running before start, and follows the context after', async () => {
    const engine = await openEngine()
    expect(engine.isRunning).toBe(false)

    await engine.start()
    expect(engine.isRunning).toBe(true)

    FakeAudioContext.instances[0]!.state = 'interrupted'
    expect(engine.isRunning).toBe(false)
  })
})

describe('the audio session', () => {
  it('is set to playback before the AudioContext is created, so the silent switch does not mute it', async () => {
    const audioSession = { type: 'auto' }
    vi.stubGlobal('navigator', { audioSession })
    const typeAtCreation: string[] = []
    class Recording extends FakeAudioContext {
      constructor() {
        super()
        typeAtCreation.push(audioSession.type)
      }
    }
    vi.stubGlobal('AudioContext', Recording)
    const engine = await openEngine()

    await engine.start()

    expect(typeAtCreation).toEqual(['playback'])
  })

  it('is left alone where the browser has none', async () => {
    expect('audioSession' in navigator).toBe(false)
    const engine = await openEngine()

    expect(await engine.start()).toBe(true)
    expect(engine.isRunning).toBe(true)
  })
})

describe('the shared reverb', () => {
  /** Starts the engine with the first `count` tracks of the starting groove. */
  async function openWithTracks(count: number) {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    // A send at 0 lets nothing through either, which would hide what mute and solo do
    for (const track of state.tracks) track.reverb = 0.5
    const update = (tracks = state.tracks.slice(0, count), soloedTrackIds: string[] = []) =>
      audioEngine.update({ ...state, tracks, soloedTrackIds, thrownTrackId: null, heldButtons: [] })
    update()
    await audioEngine.start()

    const context = FakeAudioContext.current
    const master = context.gains.find((gain) => gain.outputs.includes(context.compressor))!
    return { context, master, update, tracks: state.tracks }
  }

  /** The gains that send into this convolver: one reverb send per channel. */
  function sendsInto(context: FakeAudioContext, convolver: FakeNode) {
    return context.gains.filter((gain) => gain.outputs.includes(convolver))
  }

  /** Whether sound from `from` gets to `target`: not through a gain that is at 0, like `isHeard`. */
  function feeds(from: FakeNode, target: FakeNode, visited = new Set<FakeNode>()): boolean {
    if (from === target) return true
    if (visited.has(from) || (from instanceof FakeGain && from.gain.value === 0)) return false
    visited.add(from)
    return from.outputs.some((output) => feeds(output, target, visited))
  }

  it('is one convolver with one track', async () => {
    const { context } = await openWithTracks(1)

    expect(context.crushers).toHaveLength(1)
    expect(context.convolvers).toHaveLength(1)
  })

  it('is one convolver with several tracks', async () => {
    const { context } = await openWithTracks(4)

    expect(context.crushers).toHaveLength(4)
    expect(context.convolvers).toHaveLength(1)
  })

  it('plays the impulse into the mix', async () => {
    const { context, master } = await openWithTracks(2)
    const [reverb] = context.convolvers

    expect(reverb!.buffer).toBeTruthy()
    expect(reaches(reverb!, master)).toBe(true)
  })

  it('is fed by the reverb send of every channel', async () => {
    const { context } = await openWithTracks(3)
    const reverb = context.convolvers[0]!
    const sends = sendsInto(context, reverb)

    expect(sends).toHaveLength(3)
    for (const filter of context.filters) {
      expect(sends.some((send) => reaches(filter, send))).toBe(true)
    }
  })

  it('stays connected to the mix when a track is removed, and the others still feed it', async () => {
    const { context, master, update, tracks } = await openWithTracks(3)
    const reverb = context.convolvers[0]!
    const [removed, ...remaining] = context.filters

    update(tracks.slice(1, 3))

    expect(context.convolvers).toHaveLength(1)
    expect(reaches(reverb, master)).toBe(true)
    expect(reaches(removed!, reverb)).toBe(false)
    expect(sendsInto(context, reverb)).toHaveLength(2)
    for (const filter of remaining) expect(reaches(filter, reverb)).toBe(true)
  })

  it('gets nothing from a muted track, and gets it again once the track is unmuted', async () => {
    const { context, update, tracks } = await openWithTracks(3)
    const reverb = context.convolvers[0]!
    const [kick, snare, hat] = context.filters

    tracks[0]!.muted = true
    update()

    expect(feeds(kick!, reverb)).toBe(false)
    expect(feeds(snare!, reverb)).toBe(true)
    expect(feeds(hat!, reverb)).toBe(true)

    tracks[0]!.muted = false
    update()

    expect(feeds(kick!, reverb)).toBe(true)
  })

  it('gets nothing from the tracks that are not soloed', async () => {
    const { context, update, tracks } = await openWithTracks(3)
    const reverb = context.convolvers[0]!
    const [kick, snare, hat] = context.filters

    update(undefined, [tracks[1]!.id])

    expect(feeds(kick!, reverb)).toBe(false)
    expect(feeds(snare!, reverb)).toBe(true)
    expect(feeds(hat!, reverb)).toBe(false)

    update()

    expect(context.filters.every((filter) => feeds(filter, reverb))).toBe(true)
  })
})

/** Starts the engine with the kick only, and gives a way to change its sound and play a hit. */
async function openKick() {
  vi.resetModules()
  const { audioEngine } = await import('@/audio/AudioEngine.ts')
  const state = createGroovebox()
  const kick = state.tracks[0]!
  const update = () =>
    audioEngine.update({
      ...state,
      tracks: [kick],
      soloedTrackIds: [],
      thrownTrackId: null,
      heldButtons: [],
    })
  update()
  await audioEngine.start()

  const context = FakeAudioContext.current
  const master = context.gains.find((gain) => gain.outputs.includes(context.compressor))!
  const change = (sound: Partial<typeof kick>) => {
    Object.assign(kick, sound)
    update()
  }
  const drive = (amount: number) => change({ distortion: amount })
  const hit = () => {
    audioEngine.playSample({
      trackId: kick.id,
      chokeGroup: null,
      time: context.currentTime,
      velocity: 1,
      pitch: 0,
      tempo: 90,
      presetTempo: null,
      attack: 2,
      hold: 0,
      decay: 2_000,
    })
    return context.sources[context.sources.length - 1]!
  }
  const remove = () =>
    audioEngine.update({
      ...state,
      tracks: [],
      soloedTrackIds: [],
      thrownTrackId: null,
      heldButtons: [],
    })
  return { context, master, change, drive, hit, remove, engine: audioEngine, kickId: kick.id }
}

describe('the envelope', () => {
  /** Plays one hit of the kick at 1 s, and gives the nodes it plays through. */
  async function play(shape: { attack: number; hold: number; decay: number }, cutAt?: number) {
    const { context, kickId, engine } = await openKick()
    const hit = (time: number) =>
      engine.playSample({
        trackId: kickId,
        chokeGroup: null,
        time,
        velocity: 0.8,
        pitch: 0,
        tempo: 90,
        presetTempo: null,
        ...shape,
      })
    hit(1)
    if (cutAt !== undefined) hit(cutAt)
    const source = context.sources[0]!
    const envelope = source.outputs[0] as FakeGain
    const release = envelope.outputs[0] as FakeGain
    return { source, envelope, release }
  }

  it('rises in ATTACK, stays up for HOLD and then fades out in DECAY', async () => {
    const { source, envelope } = await play({ attack: 100, hold: 200, decay: 300 })

    expect(envelope.gain.events).toEqual([
      { method: 'setValueAtTime', value: 0, time: 1 },
      { method: 'linearRampToValueAtTime', value: 0.8, time: 1.1 },
      { method: 'setValueAtTime', value: 0.8, time: expect.closeTo(1.3) },
      { method: 'exponentialRampToValueAtTime', value: 0.0001, time: expect.closeTo(1.6) },
    ])
    expect(source.stoppedAt).toBeCloseTo(1.6)
  })

  it('takes at least 1 ms to fade out', async () => {
    const { source } = await play({ attack: 2, hold: 0, decay: 0 })

    expect(source.stoppedAt).toBeCloseTo(1.003, 4)
  })

  it('lets the sample ring out at the maximum DECAY, whatever HOLD is', async () => {
    const { source, envelope } = await play({ attack: 100, hold: 200, decay: 2_000 })

    expect(envelope.gain.events).toEqual([
      { method: 'setValueAtTime', value: 0, time: 1 },
      { method: 'linearRampToValueAtTime', value: 0.8, time: 1.1 },
    ])
    expect(source.stoppedAt).toBeNull()
  })

  it.each([
    { during: 'attack', cutAt: 1.05 },
    { during: 'hold', cutAt: 1.2 },
  ])('fades a hit cut off during its $during through the release gain', async ({ cutAt }) => {
    const { source, release } = await play({ attack: 100, hold: 200, decay: 300 }, cutAt)

    expect(release.gain.events).toEqual([
      { method: 'setValueAtTime', value: 1, time: expect.closeTo(cutAt - 0.005) },
      { method: 'linearRampToValueAtTime', value: 0, time: cutAt },
    ])
    expect(source.stoppedAt).toBe(cutAt)
  })
})

describe('skipping the distortion', () => {
  it('leaves the distortion out of the path at drive 0', async () => {
    const { context, master, hit } = await openKick()
    const source = hit()

    expect(context.distortions).toHaveLength(1)
    expect(reaches(source, context.distortions[0]!)).toBe(false)
    expect(reaches(source, master)).toBe(true)
  })

  it('plays through the distortion with drive, and skips it again back at 0', async () => {
    const { context, master, drive, hit } = await openKick()
    const distortion = context.distortions[0]!
    const source = hit()

    drive(0.4)
    expect(reaches(source, distortion)).toBe(true)
    expect(reaches(distortion, master)).toBe(true)
    expect(reaches(hit(), distortion)).toBe(true)

    drive(0)
    expect(reaches(source, distortion)).toBe(false)
    expect(reaches(source, master)).toBe(true)
  })
})

describe('skipping the delay', () => {
  const send = (amount: number) => ({ delay: amount })

  it('leaves the delay out of the path at send 0', async () => {
    const { context, master, hit } = await openKick()
    const source = hit()

    expect(context.delays).toHaveLength(1)
    expect(reaches(source, context.delays[0]!)).toBe(false)
    expect(reaches(source, master)).toBe(true)
  })

  it('plays through the delay with a send, with the feedback loop closed', async () => {
    const { context, master, change, hit } = await openKick()
    const delay = context.delays[0]!
    const source = hit()

    change(send(0.4))
    expect(reaches(source, delay)).toBe(true)
    expect(reaches(delay, master)).toBe(true)
    expect(reaches(delay.feedback, delay)).toBe(true)
    expect(reaches(delay, delay.feedback)).toBe(true)
  })

  describe('when the send goes back to 0', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    /** The default kick: feedback 0.35, a quarter note at the default tempo. */
    async function openEchoingKick() {
      const kick = await openKick()
      const delay = kick.context.delays[0]!
      kick.change(send(0.4))
      const wait = () =>
        (delayTailSeconds(delay.feedback.gain.value, delay.delayTime.value) +
          DELAY_SKIP_MARGIN_SECONDS) *
        1000
      return { ...kick, delay, wait }
    }

    it('keeps the delay connected until its tail has rung out, then skips it', async () => {
      const { master, change, hit, delay, wait } = await openEchoingKick()
      const source = hit()
      change(send(0))
      const ms = wait()

      vi.advanceTimersByTime(ms - 1)
      expect(reaches(source, delay)).toBe(true)
      expect(reaches(delay, master)).toBe(true)

      vi.advanceTimersByTime(1)
      expect(reaches(source, delay)).toBe(false)
      expect(reaches(delay, master)).toBe(false)
      expect(reaches(delay, delay.feedback)).toBe(false)
      expect(reaches(delay.feedback, delay)).toBe(false)
      expect(reaches(source, master)).toBe(true)
    })

    it('waits again from now when the feedback goes up during the wait', async () => {
      const { change, hit, delay, wait } = await openEchoingKick()
      const source = hit()
      change(send(0))
      const oldWait = wait()

      vi.advanceTimersByTime(oldWait / 2)
      change({ delayFeedback: 0.9 })
      vi.advanceTimersByTime(oldWait)
      expect(reaches(source, delay)).toBe(true)

      vi.advanceTimersByTime(wait())
      expect(reaches(source, delay)).toBe(false)
    })

    it('waits again from now when the echoes get further apart during the wait', async () => {
      const { change, hit, delay, wait } = await openEchoingKick()
      change({ delayDivision: '1/16' })
      const source = hit()
      change(send(0))
      const oldWait = wait()

      vi.advanceTimersByTime(oldWait / 2)
      change({ delayDivision: '1/4' })
      vi.advanceTimersByTime(oldWait)
      expect(reaches(source, delay)).toBe(true)

      vi.advanceTimersByTime(wait())
      expect(reaches(source, delay)).toBe(false)
    })

    it('stays connected when the send is turned up during the wait', async () => {
      const { change, hit, delay, wait } = await openEchoingKick()
      const source = hit()
      change(send(0))

      vi.advanceTimersByTime(wait() / 2)
      change(send(0.2))
      vi.advanceTimersByTime(wait() * 2)
      expect(reaches(source, delay)).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    })

    it('leaves no timer behind when the track is removed during the wait', async () => {
      const { change, remove } = await openEchoingKick()
      change(send(0))
      expect(vi.getTimerCount()).toBe(1)

      remove()
      expect(vi.getTimerCount()).toBe(0)
    })
  })
})

describe('skipping the bitcrusher', () => {
  it('leaves the crusher out of the path at 16 bits and rate 1, without stopping it', async () => {
    const { context, master, hit } = await openKick()
    const [crusher] = context.crushers
    const source = hit()

    expect(reaches(source, crusher!)).toBe(false)
    expect(reaches(source, master)).toBe(true)
    expect(crusher!.stopped).toBe(false)
  })

  it.each([
    ['bit depth below 16', { bitDepth: 8 }],
    ['rate above 1', { sampleRateReduction: 4 }],
  ])('plays through the crusher with %s, and skips it again back at neutral', async (_, sound) => {
    const { context, master, change, hit } = await openKick()
    const [crusher] = context.crushers
    const source = hit()

    change(sound)
    expect(reaches(source, crusher!)).toBe(true)
    expect(reaches(crusher!, master)).toBe(true)

    change({ bitDepth: 16, sampleRateReduction: 1 })
    expect(reaches(source, crusher!)).toBe(false)
    expect(reaches(source, master)).toBe(true)
    expect(crusher!.stopped).toBe(false)
  })

  it('crushes before it distorts when both are in use', async () => {
    const { context, master, change, hit } = await openKick()
    const [crusher] = context.crushers
    const [distortion] = context.distortions

    change({ bitDepth: 6, distortion: 0.5 })
    const source = hit()

    expect(reaches(source, crusher!)).toBe(true)
    expect(reaches(crusher!, distortion!)).toBe(true)
    expect(reaches(distortion!, crusher!)).toBe(false)
    expect(reaches(distortion!, master)).toBe(true)
  })
})
