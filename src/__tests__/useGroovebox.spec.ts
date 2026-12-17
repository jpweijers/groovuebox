import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import { FakeAudioContext, installFakeStorage, installFakeWebAudio } from './fakeWebAudio'

type Groovebox = ReturnType<(typeof import('@/composables/useGroovebox.ts'))['useGroovebox']>

/** Loads the app state from scratch, like a page reload with this saved groovebox. */
async function openWith(saved: unknown): Promise<Groovebox> {
  localStorage.setItem('groovebox', JSON.stringify(saved))
  vi.resetModules()
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  return useGroovebox()
}

function savedGroovebox(change: (groovebox: PersistedState) => void = () => {}): PersistedState {
  const groovebox = createGroovebox()
  change(groovebox)
  return groovebox
}

let groovebox: Groovebox | undefined

beforeEach(() => {
  vi.useFakeTimers()
  installFakeWebAudio()
  installFakeStorage()
})

afterEach(async () => {
  await groovebox?.stop()
  groovebox = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('opening a saved groovebox', () => {
  it('fills in settings that older saves do not have', async () => {
    const { tempo, selectedTrack, tracks } = createGroovebox()
    const oldTracks = tracks.map(({ id, name, sampleUrl, volume, pan, steps, muted }) => ({
      id,
      name,
      sampleUrl,
      volume,
      pan,
      steps,
      muted,
    }))

    groovebox = await openWith({ tempo, selectedTrack, tracks: oldTracks })

    expect(groovebox.state.value.compression).toEqual(createGroovebox().compression)
    expect(groovebox.state.value.tracks[0]).toMatchObject({
      swing: 50,
      filter: 20_000,
      decay: 2_000,
      delayDivision: '1/4',
      bitDepth: 16,
      sampleRateReduction: 1,
    })
  })

  it('brings out-of-range values back into range', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[0]!.delayFeedback = 1
        tracks[0]!.sampleRateReduction = 0
      }),
    )

    expect(groovebox.state.value.tracks[0]).toMatchObject({
      delayFeedback: 0.95,
      sampleRateReduction: 1,
    })
  })

  it('applies the saved sound on play', async () => {
    const compression = { threshold: -40, ratio: 9, attack: 0.2, release: 0.6 }
    groovebox = await openWith(
      savedGroovebox((saved) => {
        saved.tempo = 120
        saved.compression = compression
        Object.assign(saved.tracks[0]!, {
          bitDepth: 4,
          sampleRateReduction: 8,
          delayDivision: '1/4',
          delayFeedback: 0.6,
        })
      }),
    )

    await groovebox.play()

    const { compressor, crushers, delays } = FakeAudioContext.current
    expect(compressor.threshold.value).toBe(compression.threshold)
    expect(compressor.ratio.value).toBe(compression.ratio)
    expect(compressor.attack.value).toBe(compression.attack)
    expect(compressor.release.value).toBe(compression.release)
    expect(crushers[0]!.parameters.get('bitDepth')!.value).toBe(4)
    expect(crushers[0]!.parameters.get('sampleRateReduction')!.value).toBe(8)
    expect(delays[0]!.delayTime.value).toBe(0.5)
    expect(delays[0]!.feedback.gain.value).toBe(0.6)
  })
})

describe('while playing', () => {
  it('keeps delays in time when the tempo changes', async () => {
    groovebox = await openWith(savedGroovebox((saved) => (saved.tempo = 120)))
    await groovebox.play()
    expect(FakeAudioContext.current.delays[0]!.delayTime.value).toBe(0.5)

    groovebox.setBpm(60)

    expect(FakeAudioContext.current.delays[0]!.delayTime.value).toBe(1)
  })

  it('never lets delay feedback sustain forever', async () => {
    groovebox = await openWith(savedGroovebox())
    await groovebox.play()

    groovebox.setTrackParameter(groovebox.state.value.tracks[0]!.id, 'delayFeedback', 1)

    expect(FakeAudioContext.current.delays[0]!.feedback.gain.value).toBeLessThan(1)
  })

  it('cuts off a ringing sample in the same choke group', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[3]!.steps[0]!.active = true // Open Hat
        tracks[2]!.steps[1]!.active = true // Close Hat
      }),
    )
    await groovebox.play()
    const context = FakeAudioContext.current
    context.currentTime = 0.2
    vi.advanceTimersByTime(25)

    const [openHat, closedHat] = context.sources
    expect(closedHat!.startedAt).toBeGreaterThan(openHat!.startedAt!)
    expect(openHat!.stoppedAt).toBe(closedHat!.startedAt)
  })
})

describe('Clear All', () => {
  it('restores the default groovebox and can play again', async () => {
    groovebox = await openWith(savedGroovebox((saved) => (saved.tempo = 120)))
    await groovebox.play()

    await groovebox.resetAllTracks()
    expect(groovebox.state.value).toMatchObject({ tempo: 90, isPlaying: false })

    groovebox.toggleStep(groovebox.state.value.tracks[0]!.id, 0)
    await groovebox.play()

    expect(FakeAudioContext.instances).toHaveLength(2)
    expect(FakeAudioContext.current.sources).toHaveLength(1)
    expect(FakeAudioContext.current.delays[0]!.delayTime.value).toBeCloseTo(60 / 90)
  })
})
