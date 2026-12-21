import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeWorker, TickingFakeWorker } from './fakeWorker'

afterEach(() => {
  vi.unstubAllGlobals()
  FakeWorker.instances.length = 0
})

describe('FakeWorker', () => {
  it('records the messages posted to it, in order', () => {
    const worker = new FakeWorker()
    worker.postMessage({ type: 'start', intervalMs: 25 })
    worker.postMessage({ type: 'stop' })

    expect(worker.posted).toEqual([{ type: 'start', intervalMs: 25 }, { type: 'stop' }])
  })

  it('sends a message event back to listeners', () => {
    const worker = new FakeWorker()
    const received: unknown[] = []
    worker.addEventListener('message', (event) => received.push((event as MessageEvent).data))

    worker.send('tick')

    expect(received).toEqual(['tick'])
  })

  it('also reaches onmessage', () => {
    const worker = new FakeWorker()
    const onmessage = vi.fn()
    worker.onmessage = onmessage

    worker.send('tick')

    expect(onmessage).toHaveBeenCalledTimes(1)
    expect(onmessage.mock.calls[0]![0].data).toBe('tick')
  })

  it('stops sending to a removed listener', () => {
    const worker = new FakeWorker()
    const listener = vi.fn()
    worker.addEventListener('message', listener)
    worker.removeEventListener('message', listener)

    worker.send('tick')

    expect(listener).not.toHaveBeenCalled()
  })

  it('keeps every worker made, so a test can find the one that was created', () => {
    vi.stubGlobal('Worker', FakeWorker)

    const worker = new Worker('x')

    expect(FakeWorker.instances).toEqual([worker])
  })
})

describe('TickingFakeWorker', () => {
  afterEach(() => vi.useRealTimers())

  it('ticks every interval between start and stop, like tickWorker', () => {
    vi.useFakeTimers()
    const worker = new TickingFakeWorker()
    const onTick = vi.fn()
    worker.addEventListener('message', onTick)

    worker.postMessage({ type: 'start', intervalMs: 25 })
    vi.advanceTimersByTime(100)
    worker.postMessage({ type: 'stop' })
    vi.advanceTimersByTime(100)

    expect(onTick).toHaveBeenCalledTimes(4)
  })

  it('restarts the interval when started again, without ticking twice', () => {
    vi.useFakeTimers()
    const worker = new TickingFakeWorker()
    const onTick = vi.fn()
    worker.addEventListener('message', onTick)

    worker.postMessage({ type: 'start', intervalMs: 25 })
    worker.postMessage({ type: 'start', intervalMs: 25 })
    vi.advanceTimersByTime(100)

    expect(onTick).toHaveBeenCalledTimes(4)
  })

  it('still records what was posted', () => {
    const worker = new TickingFakeWorker()
    worker.postMessage({ type: 'stop' })

    expect(worker.posted).toEqual([{ type: 'stop' }])
  })
})
