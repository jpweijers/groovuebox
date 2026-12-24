import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { audioEngine, type ScheduledHit } from '@/audio/AudioEngine'
import { SCHEDULER_INTERVAL_MS, SequenceScheduler } from '@/audio/SequenceScheduler'
import { createIntervalTicker, type Ticker } from '@/audio/tickers'
import { createGroovebox } from '@/domain/create.ts'
import type { Step, Track } from '@/domain/track.interface.ts'
import { FILL } from '@/domain/fill.ts'

const TEMPO = 120
const STEP = 60 / TEMPO / 4

let now: number
let hits: { requestedAt: number; time: number }[]
let scheduler: SequenceScheduler
let onStep: ReturnType<typeof vi.fn<(step: number) => void>>
let onHit: ReturnType<typeof vi.fn<(hit: ScheduledHit) => void>>
let filling: boolean
let repeating: boolean
let latency: number

beforeEach(() => {
  vi.useFakeTimers()
  now = 0
  hits = []
  filling = false
  repeating = false
  latency = 0
  onStep = vi.fn<(step: number) => void>()
  onHit = vi.fn<(hit: ScheduledHit) => void>()
  vi.spyOn(audioEngine, 'currentTime', 'get').mockImplementation(() => now)
  vi.spyOn(audioEngine, 'outputLatency', 'get').mockImplementation(() => latency)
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
    isFilling: () => filling,
    isRepeating: () => repeating,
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
        isFilling: () => filling,
        isRepeating: () => repeating,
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

const BAR = 16 * STEP

function playTracks(tracks: Track[]) {
  scheduler = new SequenceScheduler({
    getTempo: () => TEMPO,
    getPresetTempo: () => TEMPO,
    isFilling: () => filling,
    isRepeating: () => repeating,
    getTracks: () => tracks,
    onStep,
    onHit,
    ticker: createIntervalTicker(SCHEDULER_INTERVAL_MS),
  })
  scheduler.start()
}

function track(type: Track['type'], activeSteps: number[], settings: Partial<Track> = {}) {
  const found = createGroovebox().tracks.find((entry) => entry.type === type)!
  for (const step of activeSteps) found.steps[step] = { active: true, velocity: 0.3 }
  return { ...found, sampleUrl: `/samples/${type}.flac`, ...settings }
}

/** The steps of the first bar on which a track is heard, with their velocity. */
function heard(id: string): [number, number][] {
  return onHit.mock.calls
    .map(([hit]) => hit)
    .filter((hit) => hit.trackId === id)
    .map((hit): [number, number] => [Math.round((hit.time - 0.05) / STEP), hit.velocity])
    .filter(([step]) => step < 16)
}

const activeSteps = (steps: Step[]) => steps.flatMap((step, i) => (step.active ? [i] : []))

describe('SequenceScheduler fill', () => {
  it('adds the pattern to the snare and the closed hat, around their own hits', () => {
    const snare = track('snare', [4, 12])
    const hat = track('closedHat', [0])
    filling = true
    playTracks([snare, hat])
    advance(BAR)

    for (const [filled, pattern, own] of [
      [snare, FILL.snare!, [4, 12]],
      [hat, FILL.closedHat!, [0]],
    ] as const) {
      const expected = [...new Set([...own, ...activeSteps(pattern)])]
        .sort((a, b) => a - b)
        .map((step) => [step, own.includes(step as never) ? 0.3 : pattern[step]!.velocity])
      expect(heard(filled.id)).toEqual(expected)
    }
  })

  it('builds the snare up to sixteenths in the last beat', () => {
    expect(activeSteps(FILL.snare!).filter((step) => step >= 12)).toEqual([12, 13, 14, 15])
  })

  it('leaves the other tracks alone', () => {
    const kick = track('kick', [0])
    filling = true
    playTracks([kick])
    advance(BAR)

    expect(heard(kick.id)).toEqual([[0, 0.3]])
  })

  it('leaves a track without steps silent', () => {
    const snare = track('snare', [])
    filling = true
    playTracks([snare])
    advance(BAR)

    expect(heard(snare.id)).toEqual([])
  })

  it('starts and ends at the next step that is not scheduled yet', () => {
    // Its own step is past the part of the bar under test
    const hat = track('closedHat', [15])
    playTracks([hat])
    advance(STEP * 4)
    filling = true
    advance(STEP * 4)
    filling = false
    advance(STEP * 6)

    // Scheduled 0.1 s ahead: steps 0 to 4 were already, then 5 to 8 while held
    const steps = heard(hat.id).map(([step]) => step)
    expect(steps).toEqual([5, 6, 7, 8])
  })

  it('is not held back by BARS, and does not count for it', () => {
    const snare = track('snare', [0], { bars: 4 })
    playTracks([snare])
    advance(BAR * 0.75)
    filling = true
    advance(BAR)
    filling = false
    advance(BAR * 4)

    const starts = onHit.mock.calls.map(([hit]) => Math.round((hit.time - 0.05) / STEP))
    // Held during the second, resting bar, its step 0 included
    expect(starts).toContain(20)
    // The groove's own hit still comes back four bars after it last played
    expect(starts).toContain(64)
  })

  it('does not change the steps', () => {
    const snare = track('snare', [4])
    const before = structuredClone(snare.steps)
    filling = true
    playTracks([snare])
    advance(BAR)

    expect(snare.steps).toEqual(before)
  })
})

describe('SequenceScheduler repeat', () => {
  /** Holds REPEAT from the moment `from` is the first step that isn't scheduled yet, for `count` steps. */
  function repeatFrom(from: number, count: number) {
    // Steps are scheduled 0.1 s ahead, and the first is due at 0.05 s
    advance((from - 0.5) * STEP - 0.05)
    repeating = true
    advance(count * STEP)
    repeating = false
  }

  const steps = (id: string) => heard(id).map(([step]) => step)

  it('repeats the two steps before its start, and then goes on where the groove would have been', () => {
    const kick = track('kick', [4])
    const snare = track('snare', [5, 12])
    playTracks([kick, snare])
    repeatFrom(6, 6)
    advance(BAR)

    expect(steps(kick.id)).toEqual([4, 6, 8, 10])
    expect(steps(snare.id)).toEqual([5, 7, 9, 11, 12])
  })

  it('keeps repeating across the bar line', () => {
    const kick = track('kick', [15])
    playTracks([kick])
    repeatFrom(17, 4)
    advance(BAR)

    // Step 15 and 0 come back from step 1 of the second bar on
    const starts = onHit.mock.calls.map(([hit]) => Math.round((hit.time - 0.05) / STEP))
    expect(starts).toEqual([15, 17, 19, 31])
  })

  it('swings by the step the groove is really on', () => {
    // Swinging 8ths, steps 2, 6, 10 and 14 are a whole step late at 75
    const kick = track('kick', [4], { swing: 75, swingDivision: 8 })
    playTracks([kick])
    repeatFrom(6, 4)
    advance(STEP)

    const times = onHit.mock.calls.map(([hit]) => (hit.time - 0.05) / STEP)
    expect(times.map((time) => Number(time.toFixed(3)))).toEqual([4, 7, 8])
  })

  it('leaves tracks that play once in several bars alone', () => {
    const loop = track('fx', [4, 8], { bars: 2 })
    playTracks([loop])
    repeatFrom(6, 6)
    advance(BAR)

    expect(steps(loop.id)).toEqual([4, 8])
  })

  it('repeats the fill too when FILL is held', () => {
    const snare = track('snare', [0])
    filling = true
    playTracks([snare])
    repeatFrom(6, 6)
    filling = false
    advance(STEP)

    // The fill has a hit on step 4 and none on step 5
    expect(steps(snare.id)).toEqual([0, 4, 6, 8, 10])
  })

  it('starts afresh with every press', () => {
    const kick = track('kick', [2, 8])
    playTracks([kick])
    repeatFrom(4, 2)
    advance(STEP * 4)
    repeating = true
    advance(STEP * 4)

    expect(steps(kick.id)).toEqual([2, 4, 8, 10, 12])
  })
})

describe('SequenceScheduler tape', () => {
  /** The times it tells the engine to bring the sound back at, in steps from the start. */
  function beatsWith(settings: Partial<Track>) {
    const bringBack = vi.spyOn(audioEngine, 'bringBackTape').mockReturnValue()
    playTracks([track('kick', [0], settings)])
    advance(BAR / 2)
    return bringBack.mock.calls.map(([time]) => time)
  }

  it('offers every beat to come back at, while it can still be scheduled', () => {
    const times = beatsWith({})

    expect(times.map((time) => Number(((time - 0.05) / STEP).toFixed(3)))).toEqual([0, 4, 8])
  })

  it('comes back in time for a hit with an early offset', () => {
    const times = beatsWith({ offset: -50 })

    // The first beat is due at 0.1 s, its hit at 0.05 s
    expect(times[0]).toBeCloseTo(0.05)
    expect(times[1]).toBeCloseTo(0.05 + 4 * STEP)
  })
})

describe('SequenceScheduler with output latency', () => {
  /** When each callback ran, on the audio clock in milliseconds. */
  let shown: { step: number[]; hit: number[]; tempo: number[] }
  let tempo: number

  const clock = () => Math.round(now * 1000)

  function start() {
    shown = { step: [], hit: [], tempo: [] }
    tempo = TEMPO
    const kick = track('kick', [0, 4, 8])
    scheduler = new SequenceScheduler({
      getTempo: () => tempo,
      getPresetTempo: () => TEMPO,
      isFilling: () => filling,
      isRepeating: () => repeating,
      getTracks: () => [kick],
      onStep: () => shown.step.push(clock()),
      onHit: () => shown.hit.push(clock()),
      onTempo: () => shown.tempo.push(clock()),
      ticker: createIntervalTicker(SCHEDULER_INTERVAL_MS),
    })
    scheduler.start()
  }

  /** Moves the clock a millisecond at a time, to see exactly when a callback runs. */
  function run(milliseconds: number) {
    for (let elapsed = 0; elapsed < milliseconds; elapsed++) {
      now = (clock() + 1) / 1000
      vi.advanceTimersByTime(1)
    }
  }

  function record(outputLatency: number) {
    now = 0
    hits = []
    latency = outputLatency
    start()
    run(100)
    tempo = 100
    run(900)
    scheduler.stop()
    // Without the step 0 that `stop` shows
    shown.step.pop()
    return { ...shown, sent: hits.map((hit) => hit.time) }
  }

  it('shows steps, hits and tempo changes later, and plays at the same times', () => {
    const without = record(0)
    const delayed = record(0.2)

    for (const callback of ['step', 'hit', 'tempo'] as const) {
      const later = without[callback].map((time) => time + 200).filter((time) => time <= 1000)
      expect(later.length).toBeGreaterThan(0)
      expect(delayed[callback]).toHaveLength(later.length)
      // Timers drop fractions of a millisecond
      for (const [i, time] of later.entries()) {
        expect(Math.abs(delayed[callback][i]! - time)).toBeLessThanOrEqual(1)
      }
    }
    expect(delayed.sent).toEqual(without.sent)
  })

  it('applies a changed latency to the steps scheduled after it', () => {
    start()
    // Step 0 at 50 ms is scheduled, step 1 at 175 ms is not yet
    run(50)
    latency = 0.2
    run(500)

    expect(shown.step.slice(0, 3)).toEqual([50, 375, 500])
  })

  it('drops the waiting callbacks on stop', () => {
    latency = 1
    start()
    run(500)

    scheduler.stop()
    run(2000)

    // Only the step 0 that `stop` shows
    expect(shown).toEqual({ step: [500], hit: [], tempo: [] })
  })
})
