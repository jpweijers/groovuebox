import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChokeGroup } from '@/domain/choke-groups.enum.ts'
import { createGroovebox } from '@/domain/create.ts'
import { makeupGainDb, toDb, toLinear } from '@/audio/compression.ts'
import {
  FakeAudioContext,
  FakeGain,
  type FakeNode,
  installFakeWebAudio,
  isHeard,
} from './fakeWebAudio'
import { DELAY_SKIP_MARGIN_SECONDS, delayTailSeconds } from '@/audio/TrackChannel.ts'

type Engine = (typeof import('@/audio/AudioEngine.ts'))['audioEngine']

async function openEngine(): Promise<Engine> {
  vi.resetModules()
  const { audioEngine } = await import('@/audio/AudioEngine.ts')
  const { tempo, compression, tracks } = createGroovebox()
  audioEngine.update({ tempo, compression, tracks, soloedTrackIds: [] })
  return audioEngine
}

/** Whether a path of connections leads from `from` to `target`. */
function reaches(from: FakeNode, target: FakeNode, visited = new Set<FakeNode>()): boolean {
  if (from === target) return true
  if (visited.has(from)) return false
  visited.add(from)
  return from.outputs.some((output) => reaches(output, target, visited))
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
    const audible = () => ({ ...state, soloedTrackIds: [] })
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
    audioEngine.update({ ...state, soloedTrackIds: [] })

    await expect(audioEngine.start()).resolves.toBe(true)
    const hit = (trackId: string) =>
      audioEngine.playSample({
        trackId,
        chokeGroup: null,
        time: 1,
        velocity: 1,
        pitch: 0,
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
    audioEngine.update({ ...state, soloedTrackIds: [] })
    await audioEngine.start()
    const hit = () =>
      audioEngine.playSample({
        trackId: kick.id,
        chokeGroup: null,
        time: 1,
        velocity: 1,
        pitch: 0,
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
    const { tempo, tracks, compression: current } = createGroovebox()
    engine.update({
      tempo,
      tracks,
      soloedTrackIds: [],
      compression: { ...current, ...compression },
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

describe('releasing a decaying hit', () => {
  /** Starts the engine with the starting groove, and gives a way to play a track's hit directly. */
  async function openPlaying() {
    vi.resetModules()
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const state = createGroovebox()
    audioEngine.update({ ...state, soloedTrackIds: [] })
    await audioEngine.start()
    const hit = (trackId: string, chokeGroup: ChokeGroup, time: number) =>
      audioEngine.playSample({
        trackId,
        chokeGroup,
        time,
        velocity: 1,
        pitch: 0,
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

    audioEngine.update({ ...createGroovebox(), soloedTrackIds: [] })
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
      audioEngine.update({ ...state, tracks, soloedTrackIds })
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

  it('plays the impulse into master', async () => {
    const { context, master } = await openWithTracks(2)
    const [reverb] = context.convolvers

    expect(reverb!.buffer).toBeTruthy()
    expect(reverb!.outputs).toEqual([master])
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

  it('stays connected to master when a track is removed, and the others still feed it', async () => {
    const { context, master, update, tracks } = await openWithTracks(3)
    const reverb = context.convolvers[0]!
    const [removed, ...remaining] = context.filters

    update(tracks.slice(1, 3))

    expect(context.convolvers).toHaveLength(1)
    expect(reverb.outputs).toEqual([master])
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
  const update = () => audioEngine.update({ ...state, tracks: [kick], soloedTrackIds: [] })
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
      attack: 2,
      hold: 0,
      decay: 2_000,
    })
    return context.sources[context.sources.length - 1]!
  }
  const remove = () => audioEngine.update({ ...state, tracks: [], soloedTrackIds: [] })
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
