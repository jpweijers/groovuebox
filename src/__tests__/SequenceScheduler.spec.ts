import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { audioEngine, type ScheduledHit } from '@/audio/AudioEngine'
import { SCHEDULER_INTERVAL_MS, SequenceScheduler } from '@/audio/SequenceScheduler'
import { createIntervalTicker, type Ticker } from '@/audio/tickers'
import { createGroovebox } from '@/domain/create.ts'
import type { Track } from '@/domain/track.interface.ts'

const TEMPO = 120
const STEP = 60 / TEMPO / 4

let now: number
let hits: { requestedAt: number; time: number }[]
let scheduler: SequenceScheduler
let onStep: ReturnType<typeof vi.fn<(step: number) => void>>
let onHit: ReturnType<typeof vi.fn<(hit: ScheduledHit) => void>>

beforeEach(() => {
  vi.useFakeTimers()
  now = 0
  hits = []
  onStep = vi.fn<(step: number) => void>()
  onHit = vi.fn<(hit: ScheduledHit) => void>()
  vi.spyOn(audioEngine, 'currentTime', 'get').mockImplementation(() => now)
  vi.spyOn(audioEngine, 'playSample').mockImplementation(({ time }) => {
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

  scheduler = new SequenceScheduler({
    getTempo: () => TEMPO,
    getPresetTempo: () => TEMPO,
    getTracks: () => [track],
    onStep,
    onHit,
    ticker: createIntervalTicker(SCHEDULER_INTERVAL_MS),
  })
  scheduler.start()
  advance(seconds)
  return track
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

describe('SequenceScheduler', () => {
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

  describe('a track that plays once in several bars', () => {
    const BAR = 16 * STEP

    it.each([2, 4, 8, 16] as const)('plays all its steps in one bar out of %i', (bars) => {
      play({ bars }, [0, 8], BAR * (bars + 0.75))
      expect(gaps()).toEqual([8, bars * 16 - 8, 8])
    })

    it('plays a step that is turned on later without waiting', () => {
      const track = play({ bars: 4 }, [], BAR * 1.5)
      expect(hits).toEqual([])

      track.steps[0]!.active = true
      advance(BAR)
      expect(hits).toHaveLength(1)
    })

    it('plays a new sample without waiting', () => {
      const track = play({ bars: 4 }, [0], BAR * 0.5)

      track.sampleUrl = '/samples/other.flac'
      advance(BAR)
      expect(gaps()).toEqual([16])
    })

    it('plays at once after a stop and a new start', () => {
      play({ bars: 4 }, [0], BAR * 0.5)

      scheduler.stop()
      scheduler.start()
      advance(BAR * 0.5)
      expect(hits).toHaveLength(2)
    })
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

  describe('onHit', () => {
    it('fires when the hit is heard, offset included', () => {
      // The step is due at 0.05 s, the hit 50 ms later
      play({ offset: 50 }, [0], 0)
      advance(0.075)
      expect(onStep).toHaveBeenCalledWith(0)
      expect(onHit).not.toHaveBeenCalled()

      advance(0.05)
      expect(onHit).toHaveBeenCalledTimes(1)
      expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ time: 0.1 }))
    })

    it('carries the pitch and envelope of the track', () => {
      play({ pitch: 3, attack: 40, hold: 50, decay: 600 }, [0], 0.2)

      expect(onHit).toHaveBeenCalledWith(
        expect.objectContaining({ pitch: 3, attack: 40, hold: 50, decay: 600 }),
      )
    })

    it('tells which track was hit', () => {
      play({ id: 'kick' }, [0], 0.2)

      expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ trackId: 'kick' }))
    })

    it('fires early for an early offset', () => {
      play({ offset: -50 }, [0], 0)

      advance(0.075)
      expect(onHit).toHaveBeenCalledTimes(1)
      expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ time: 0.05 }))
    })

    it('does not fire after stop', () => {
      play({}, ALL_STEPS, 0)
      scheduler.stop()
      advance(1)

      expect(onHit).not.toHaveBeenCalled()
    })

    it('does not fire for tracks without a sample', () => {
      play({ sampleUrl: '' }, [0, 1])

      expect(onHit).not.toHaveBeenCalled()
    })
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
      { swing: 70, offset: -100 },
      { swing: 75, offset: -50 },
      { swing: 25, offset: 100 },
    ])('swing $swing, offset $offset ms', (settings) => {
      play(settings, ALL_STEPS)
      expect(hits.length).toBeGreaterThan(10)
      expect(lateHits()).toEqual([])
    })
  })

  describe('ticker', () => {
    function fakeTicker() {
      let onTick: () => void = () => {}
      const ticker = {
        start: vi.fn((callback: () => void) => {
          onTick = callback
        }),
        stop: vi.fn(),
      } satisfies Ticker
      return { ticker, tick: () => onTick() }
    }

    function create(ticker: Ticker, track: Track) {
      scheduler = new SequenceScheduler({
        getTempo: () => TEMPO,
        getPresetTempo: () => TEMPO,
        getTracks: () => [track],
        onStep,
        onHit,
        ticker,
      })
    }

    function trackWithAllSteps(): Track {
      const track: Track = { ...createGroovebox().tracks[0]! }
      for (const step of ALL_STEPS) track.steps[step]!.active = true
      return track
    }

    it('starts the ticker once, even when started twice', () => {
      const { ticker } = fakeTicker()
      create(ticker, trackWithAllSteps())

      scheduler.start()
      scheduler.start()

      expect(ticker.start).toHaveBeenCalledTimes(1)
    })

    it('stops the ticker when stopped', () => {
      const { ticker } = fakeTicker()
      create(ticker, trackWithAllSteps())

      scheduler.start()
      scheduler.stop()

      expect(ticker.stop).toHaveBeenCalledTimes(1)
    })

    it('schedules the hits that are due on every tick', () => {
      const { ticker, tick } = fakeTicker()
      create(ticker, trackWithAllSteps())
      scheduler.start()
      const afterStart = hits.length

      now += 0.5
      tick()

      expect(hits.length).toBeGreaterThan(afterStart)
      expect(hits[hits.length - 1]!.time).toBeLessThan(now + 0.1)
    })
  })
})
