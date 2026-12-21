import { throttlePerFrame } from '@/composables/throttlePerFrame.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('throttlePerFrame', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const nextFrame = () => vi.advanceTimersToNextFrame()

  it('runs a first call at once', () => {
    const fn = vi.fn()
    throttlePerFrame(fn)(1)

    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenLastCalledWith(1)
  })

  it('runs more calls in the same frame once after a frame, with the latest arguments', () => {
    const fn = vi.fn()
    const throttled = throttlePerFrame(fn)

    for (const value of [1, 2, 3, 4, 5]) throttled(value)
    expect(fn).toHaveBeenCalledTimes(1)

    nextFrame()
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(5)

    nextFrame()
    nextFrame()
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('runs a call after a quiet frame at once again', () => {
    const fn = vi.fn()
    const throttled = throttlePerFrame(fn)

    throttled(1)
    nextFrame()
    throttled(2)

    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(2)
  })

  it('flush() runs a pending call now, once', () => {
    const fn = vi.fn()
    const throttled = throttlePerFrame(fn)

    throttled(1)
    throttled(2)
    throttled.flush()
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(2)

    nextFrame()
    nextFrame()
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('flush() without a pending call does nothing', () => {
    const fn = vi.fn()
    const throttled = throttlePerFrame(fn)

    throttled(1)
    throttled.flush()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('cancel() drops a pending call', () => {
    const fn = vi.fn()
    const throttled = throttlePerFrame(fn)

    throttled(1)
    throttled(2)
    throttled.cancel()
    nextFrame()
    nextFrame()

    expect(fn).toHaveBeenCalledTimes(1)
    throttled.flush()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('runs at once again after cancel()', () => {
    const fn = vi.fn()
    const throttled = throttlePerFrame(fn)

    throttled(1)
    throttled(2)
    throttled.cancel()
    throttled(3)

    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(3)
  })
})
