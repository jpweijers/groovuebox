import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import { FakeAudioContext, FakeOfflineAudioContext, installFakeWebAudio } from './fakeWebAudio'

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
