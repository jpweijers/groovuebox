import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import {
  FakeAudioContext,
  FakeOfflineAudioContext,
  installFakeWebAudio,
  isHeard,
} from './fakeWebAudio'

type Engine = (typeof import('@/audio/AudioEngine.ts'))['audioEngine']

async function openEngine(): Promise<Engine> {
  vi.resetModules()
  const { audioEngine } = await import('@/audio/AudioEngine.ts')
  const { tempo, compression, tracks } = createGroovebox()
  audioEngine.update({ tempo, compression, tracks, soloedTrackIds: [] })
  return audioEngine
}

const sampleUrl = createGroovebox().tracks[0]!.sampleUrl

beforeEach(() => installFakeWebAudio())
afterEach(() => vi.unstubAllGlobals())

describe('loading one sample', () => {
  it('creates no AudioContext, because that needs a click', async () => {
    const engine = await openEngine()

    await engine.loadSample(sampleUrl)

    expect(FakeAudioContext.instances).toHaveLength(0)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('decodes with an OfflineAudioContext', async () => {
    const engine = await openEngine()

    await engine.loadSample(sampleUrl)

    expect(FakeOfflineAudioContext.instances).toHaveLength(1)
  })

  it('gives the decoded sample', async () => {
    const engine = await openEngine()

    expect(await engine.loadSample(sampleUrl)).toMatchObject({ numberOfChannels: 1, length: 640 })
  })

  it('is not fetched again when loaded twice or when playing afterwards', async () => {
    const engine = await openEngine()

    await engine.loadSample(sampleUrl)
    await engine.loadSample(sampleUrl)
    await engine.start()

    const fetched = vi.mocked(fetch).mock.calls.filter(([url]) => url === sampleUrl)
    expect(fetched).toHaveLength(1)
  })

  it('tries again after a failure', async () => {
    const engine = await openEngine()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await expect(engine.loadSample(sampleUrl)).rejects.toThrow('offline')
    await expect(engine.loadSample(sampleUrl)).resolves.toMatchObject({ length: 640 })
  })
})

describe('the compressor', () => {
  it('gets the knee that the compression curve is drawn with', async () => {
    const engine = await openEngine()

    await engine.start()

    expect(FakeAudioContext.current.compressor.knee.value).toBe(30)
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
    const after = analysers.find((analyser) => compressor.outputs.includes(analyser))!
    const before = analysers.find((analyser) => analyser !== after)!
    const lookahead = allDelays.find((delay) => delay.outputs.includes(before))!

    return { engine, context, compressor, master, before, after, lookahead }
  }

  it('gives nothing before the first start, and creates no AudioContext', async () => {
    const engine = await openEngine()

    expect(engine.readMix()).toBeNull()
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('measures before through a delay of 6 ms, and after right behind the compressor', async () => {
    const { context, compressor, master, before, after, lookahead } = await openMix()

    expect(context.analysers).toHaveLength(2)
    expect(master.outputs).toContain(lookahead)
    expect(lookahead.delayTime.value).toBe(0.006)
    expect(lookahead.outputs).toEqual([before])
    expect(compressor.outputs).toContain(after)
  })

  it('does not change what you hear', async () => {
    const { context, compressor, master, before, after, lookahead } = await openMix()

    expect([before, after, lookahead].some((node) => isHeard(node))).toBe(false)
    expect(master.outputs).toEqual(expect.arrayContaining([compressor, lookahead]))
    expect(master.outputs).toHaveLength(2)
    expect(compressor.outputs).toContain(context.destination)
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
})
