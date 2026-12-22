import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createIntervalTicker, createWorkerTicker } from '@/audio/tickers'
import { FakeWorker } from './fakeWorker'

beforeEach(() => {
  vi.stubGlobal('Worker', FakeWorker)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  FakeWorker.instances.length = 0
})

describe('createIntervalTicker', () => {
  it('ticks every interval until stopped', () => {
    vi.useFakeTimers()
    const onTick = vi.fn()
    const ticker = createIntervalTicker(25)

    ticker.start(onTick)
    vi.advanceTimersByTime(100)
    ticker.stop()
    vi.advanceTimersByTime(100)

    expect(onTick).toHaveBeenCalledTimes(4)
  })
})

describe('createIntervalTicker, started twice', () => {
  it('ticks only for the latest start', () => {
    vi.useFakeTimers()
    const first = vi.fn()
    const second = vi.fn()
    const ticker = createIntervalTicker(25)

    ticker.start(first)
    ticker.start(second)
    vi.advanceTimersByTime(100)
    ticker.stop()

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(4)
  })
})

describe('createWorkerTicker', () => {
  it('makes no Worker until the first start', () => {
    createWorkerTicker(25)

    expect(FakeWorker.instances).toHaveLength(0)
  })

  it('posts start with the interval', () => {
    const ticker = createWorkerTicker(25)

    ticker.start(() => {})

    expect(FakeWorker.instances[0]!.posted).toEqual([{ type: 'start', intervalMs: 25 }])
  })

  it('posts stop', () => {
    const ticker = createWorkerTicker(25)
    ticker.start(() => {})

    ticker.stop()

    expect(FakeWorker.instances[0]!.posted[1]).toEqual({ type: 'stop' })
  })

  it('reuses one Worker across start and stop', () => {
    const ticker = createWorkerTicker(25)

    ticker.start(() => {})
    ticker.stop()
    ticker.start(() => {})

    expect(FakeWorker.instances).toHaveLength(1)
    expect(FakeWorker.instances[0]!.posted).toEqual([
      { type: 'start', intervalMs: 25 },
      { type: 'stop' },
      { type: 'start', intervalMs: 25 },
    ])
  })

  it('calls onTick for each tick message', () => {
    const onTick = vi.fn()
    const ticker = createWorkerTicker(25)
    ticker.start(onTick)

    FakeWorker.instances[0]!.send('tick')
    FakeWorker.instances[0]!.send('tick')

    expect(onTick).toHaveBeenCalledTimes(2)
  })

  it('calls only the latest onTick after a restart', () => {
    const first = vi.fn()
    const second = vi.fn()
    const ticker = createWorkerTicker(25)
    ticker.start(first)
    ticker.stop()
    ticker.start(second)

    FakeWorker.instances[0]!.send('tick')

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('ignores ticks after stop', () => {
    const onTick = vi.fn()
    const ticker = createWorkerTicker(25)
    ticker.start(onTick)
    ticker.stop()

    FakeWorker.instances[0]!.send('tick')

    expect(onTick).not.toHaveBeenCalled()
  })

  it('does nothing when stopped before it ever started', () => {
    createWorkerTicker(25).stop()

    expect(FakeWorker.instances).toHaveLength(0)
  })
})
