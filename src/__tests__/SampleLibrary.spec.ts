import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import { FakeAudioContext, FakeOfflineAudioContext, installFakeWebAudio } from './fakeWebAudio'

type Library = (typeof import('@/audio/SampleLibrary.ts'))['sampleLibrary']

async function openLibrary(): Promise<Library> {
  vi.resetModules()
  const { sampleLibrary } = await import('@/audio/SampleLibrary.ts')
  return sampleLibrary
}

const sampleUrl = createGroovebox().tracks[0]!.sampleUrl

beforeEach(() => installFakeWebAudio())
afterEach(() => vi.unstubAllGlobals())

describe('loading one sample', () => {
  it('creates no AudioContext, because that needs a click', async () => {
    const library = await openLibrary()

    await library.load(sampleUrl)

    expect(FakeAudioContext.instances).toHaveLength(0)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('decodes with an OfflineAudioContext', async () => {
    const library = await openLibrary()

    await library.load(sampleUrl)

    expect(FakeOfflineAudioContext.instances).toHaveLength(1)
  })

  it('gives the decoded sample', async () => {
    const library = await openLibrary()

    expect(await library.load(sampleUrl)).toMatchObject({ numberOfChannels: 1, length: 640 })
  })

  it('is not fetched again when loaded twice', async () => {
    const library = await openLibrary()

    await library.load(sampleUrl)
    await library.load(sampleUrl)

    const fetched = vi.mocked(fetch).mock.calls.filter(([url]) => url === sampleUrl)
    expect(fetched).toHaveLength(1)
  })

  it('tries again after a failure', async () => {
    const library = await openLibrary()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await expect(library.load(sampleUrl)).rejects.toThrow('offline')
    await expect(library.load(sampleUrl)).resolves.toMatchObject({ length: 640 })
  })
})

const otherUrl = '/samples/house/HS_KCK_Round_01.flac'

function fetchesOf(url: string): number {
  return vi.mocked(fetch).mock.calls.filter(([fetched]) => fetched === url).length
}

describe('asking for a sample', () => {
  it('gives null for no sample, and fetches nothing', async () => {
    const library = await openLibrary()

    expect(library.sample('')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('is loading at first, starts one fetch, then gives the sample', async () => {
    const library = await openLibrary()

    expect(library.sample(sampleUrl)).toBe('loading')
    expect(library.sample(sampleUrl)).toBe('loading')
    expect(fetchesOf(sampleUrl)).toBe(1)

    await vi.waitFor(() => expect(library.sample(sampleUrl)).toMatchObject({ length: 640 }))
    expect(library.sample(sampleUrl)).toBe(await library.load(sampleUrl))
    expect(fetchesOf(sampleUrl)).toBe(1)
  })

  it('is failed after a failure, and does not fetch again', async () => {
    const library = await openLibrary()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    library.sample(sampleUrl)
    await vi.waitFor(() => expect(library.sample(sampleUrl)).toBe('failed'))
    library.sample(sampleUrl)

    expect(fetchesOf(sampleUrl)).toBe(1)
  })

  it('gives the sample once a load after the failure succeeds', async () => {
    const library = await openLibrary()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))
    await expect(library.load(sampleUrl)).rejects.toThrow('offline')
    expect(library.sample(sampleUrl)).toBe('failed')

    const sample = await library.load(sampleUrl)

    expect(library.sample(sampleUrl)).toBe(sample)
  })
})

describe('preparing samples', () => {
  it('loads every sample, and skips no sample', async () => {
    const library = await openLibrary()

    await library.prepare([sampleUrl, '', otherUrl])

    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([sampleUrl, otherUrl])
    expect(library.sample(sampleUrl)).toMatchObject({ length: 640 })
    expect(library.sample(otherUrl)).toMatchObject({ length: 640 })
  })

  it('resolves when a load fails, and remembers the failure', async () => {
    const library = await openLibrary()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await expect(library.prepare([sampleUrl, otherUrl])).resolves.toBeUndefined()

    expect(library.sample(sampleUrl)).toBe('failed')
    expect(library.sample(otherUrl)).toMatchObject({ length: 640 })
  })

  it('forgets failures and loads them again', async () => {
    const library = await openLibrary()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))
    await library.prepare([sampleUrl])

    await library.prepare([sampleUrl])

    expect(fetchesOf(sampleUrl)).toBe(2)
    expect(library.sample(sampleUrl)).toMatchObject({ length: 640 })
  })

  it('does not fetch a sample again that is already there', async () => {
    const library = await openLibrary()
    await library.load(sampleUrl)

    await library.prepare([sampleUrl])

    expect(fetchesOf(sampleUrl)).toBe(1)
  })
})

describe('when a load settles', () => {
  it('is told once per finished load, success or failure, whichever method started it', async () => {
    const library = await openLibrary()
    const settled = vi.fn()
    library.onSettled(settled)
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await library.load(sampleUrl).catch(() => {})
    expect(settled).toHaveBeenCalledTimes(1)

    await library.load(sampleUrl)
    await library.load(sampleUrl)
    expect(settled).toHaveBeenCalledTimes(2)

    library.sample(otherUrl)
    library.sample(otherUrl)
    await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(3))

    await library.prepare([sampleUrl, otherUrl])
    expect(settled).toHaveBeenCalledTimes(3)
  })

  it('already knows the outcome when it is told', async () => {
    const library = await openLibrary()
    const seen: ReturnType<Library['sample']>[] = []
    library.onSettled(() => seen.push(library.sample(sampleUrl)))
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await library.load(sampleUrl).catch(() => {})
    await library.load(sampleUrl)

    expect(seen).toEqual(['failed', expect.objectContaining({ length: 640 })])
    expect(fetchesOf(sampleUrl)).toBe(2)
  })
})
