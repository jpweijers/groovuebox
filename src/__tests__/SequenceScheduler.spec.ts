import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { audioEngine } from '@/audio/AudioEngine'
import { SequencerScheduler } from '@/audio/SequenceScheduler'
import { createGroovebox } from '@/domain/create.ts'
import type { Track } from '@/domain/track.interface.ts'

const TEMPO = 120
const STEP = 60 / TEMPO / 4

let now: number
let hits: { requestedAt: number; time: number }[]
let scheduler: SequencerScheduler
let onStep: ReturnType<typeof vi.fn<(step: number) => void>>

beforeEach(() => {
  vi.useFakeTimers()
  now = 0
  hits = []
  onStep = vi.fn<(step: number) => void>()
  vi.spyOn(audioEngine, 'currentTime', 'get').mockImplementation(() => now)
  vi.spyOn(audioEngine, 'playSample').mockImplementation((_id, time) => {
    hits.push({ requestedAt: now, time })
  })
})

afterEach(() => {
  scheduler.stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function play(settings: Partial<Track>, activeSteps: number[], seconds = 1.9) {
  const track: Track = { ...createGroovebox().tracks[0]!, ...settings }
  for (const step of activeSteps) track.steps[step]!.active = true

  scheduler = new SequencerScheduler({ getTempo: () => TEMPO, getTracks: () => [track], onStep })
  scheduler.start()
  advance(seconds)
}

function advance(seconds: number) {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.025) {
    now += 0.025
    vi.advanceTimersByTime(25)
  }
}

/** Gaps between consecutive hits, measured in steps. */
function gaps(): number[] {
  return hits.slice(1).map((hit, i) => Number(((hit.time - hits[i]!.time) / STEP).toFixed(3)))
}

const ALL_STEPS = Array.from({ length: 16 }, (_, step) => step)

describe('SequencerScheduler', () => {
  it('spaces straight steps evenly', () => {
    play({}, [0, 1, 2, 4])
    expect(gaps()).toEqual([1, 1, 2])
  })

  it('delays every second 8th note when swinging 8ths', () => {
    play({ swing: 75, swingDivision: 8 }, [0, 2, 4, 6])
    expect(gaps()).toEqual([3, 1, 3])
  })

  it('delays every second 16th note when swinging 16ths', () => {
    play({ swing: 75, swingDivision: 16 }, [0, 1, 2, 3])
    expect(gaps()).toEqual([1.5, 0.5, 1.5])
  })

  it('loops after 16 steps', () => {
    play({}, [0], 3)
    expect(gaps()).toEqual([16])
  })

  it('skips tracks without a sample', () => {
    play({ sampleUrl: '' }, [0, 1])
    expect(hits).toEqual([])
  })

  it('stops requesting hits and returns to the first step', () => {
    play({}, ALL_STEPS, 0.5)
    const count = hits.length
    expect(count).toBeGreaterThan(0)

    scheduler.stop()
    advance(0.5)

    expect(hits).toHaveLength(count)
    expect(onStep).toHaveBeenLastCalledWith(0)
  })

  describe('requests every hit before it is due', () => {
    const lateHits = () => hits.filter((hit) => hit.time < hit.requestedAt)

    it.each([
      { swing: 50, offset: 0 },
      { swing: 50, offset: -100 },
      { swing: 50, offset: 100 },
      { swing: 75, offset: 0 },
      { swing: 25, offset: 0 },
      { swing: 25, offset: -100 },
    ])('swing $swing, offset $offset ms', (settings) => {
      play(settings, ALL_STEPS)
      expect(hits.length).toBeGreaterThan(10)
      expect(lateHits()).toEqual([])
    })

    // Known bug: swing and a negative offset cancel out in getMaximumEarlyOffset.
    // Vitest reports this test once the bug is fixed; change it to a normal `it` then.
    it.fails('swing 70, offset -100 ms', () => {
      play({ swing: 70, offset: -100 }, ALL_STEPS)
      expect(lateHits()).toEqual([])
    })
  })
})
