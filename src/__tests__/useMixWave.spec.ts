import { effectScope, nextTick, reactive, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COLUMN_COUNT } from '@/audio/mix-wave.ts'
import { createGroovebox } from '@/domain/create.ts'
import { FakeAudioContext, installFakeWebAudio } from './fakeWebAudio'

let scope: EffectScope

beforeEach(() => {
  vi.resetModules()
  installFakeWebAudio()
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function openWave({ active = true, isPlaying = false, started = true } = {}) {
  const { audioEngine } = await import('@/audio/AudioEngine.ts')
  const { useMixWave } = await import('@/composables/useMixWave.ts')
  const { tempo, compression, master, tracks } = createGroovebox()
  audioEngine.update({
    tempo,
    compression,
    master,
    tracks,
    soloedTrackIds: [],
    thrownTrackId: null,
    heldButtons: [],
  })
  if (started) await audioEngine.start()
  // Only now: loading the samples needs real timers
  vi.useFakeTimers()

  const readMix = vi.spyOn(audioEngine, 'readMix')
  const inputs = reactive({ active, isPlaying, compression: { ...compression } })
  const { columns } = scope.run(() =>
    useMixWave(
      () => inputs.active,
      () => inputs.isPlaying,
      () => inputs.compression,
    ),
  )!

  /** Sets the level of the mix, before and after the compressor. */
  const play = (level: number) => {
    for (const analyser of FakeAudioContext.current.analysers) analyser.level = level
  }

  /** Lets time pass, for the frames and for the audio. */
  const run = async (milliseconds: number) => {
    for (let passed = 0; passed < milliseconds; passed += 20) {
      if (started) FakeAudioContext.current.currentTime += 0.02
      vi.advanceTimersByTime(20)
    }
    await nextTick()
  }

  /** Whether it still measures. */
  const isRunning = async () => {
    readMix.mockClear()
    await run(100)
    return readMix.mock.calls.length > 0
  }

  return { audioEngine, inputs, columns, readMix, play, run, isRunning }
}

describe('useMixWave', () => {
  it('fills while playing', async () => {
    const { columns, play, run } = await openWave({ isPlaying: true })
    expect(columns.value).toEqual([])

    play(0.5)
    await run(500)

    expect(columns.value.length).toBeGreaterThan(40)
    expect(columns.value.length).toBeLessThanOrEqual(50)
    expect(columns.value.every(({ before, after }) => before === 0.5 && after === 0.5)).toBe(true)
  })

  it('updates at most 30 times a second, and still fills', async () => {
    const { columns, readMix, play, run } = await openWave({ isPlaying: true })
    play(0.5)
    await run(100)
    readMix.mockClear()
    const before = columns.value.length

    // 1 second of 16 ms frames
    for (let frame = 0; frame < 62; frame++) {
      FakeAudioContext.current.currentTime += 0.016
      vi.advanceTimersByTime(16)
    }
    await nextTick()

    expect(readMix.mock.calls.length).toBeGreaterThan(0)
    expect(readMix.mock.calls.length).toBeLessThanOrEqual(30)
    // About 100 columns a second
    expect(columns.value.length - before).toBeGreaterThan(90)
    expect(columns.value.every(({ before, after }) => before === 0.5 && after === 0.5)).toBe(true)
  })

  it('leaves the make-up knob out of the reduction, not the automatic gain', async () => {
    const { inputs, columns, play, run } = await openWave({ isPlaying: true })
    play(0.5)
    // The automatic gain is cancelled: at make-up 0, the same level before and after is no reduction
    Object.assign(inputs.compression, { threshold: -40, ratio: 9, makeup: 0 })
    await run(100)
    expect(columns.value[columns.value.length - 1]!.reductionDb).toBeCloseTo(0)

    inputs.compression.makeup = 6
    await run(100)

    expect(columns.value[0]!.reductionDb).toBeCloseTo(0)
    expect(columns.value[columns.value.length - 1]!.reductionDb).toBeCloseTo(-6)
  })

  it('keeps running after stop while there is sound', async () => {
    const { inputs, play, run, isRunning } = await openWave({ isPlaying: true })
    play(0.5)
    await run(500)

    inputs.isPlaying = false
    await run(5000)

    expect(await isRunning()).toBe(true)
  })

  it('pauses after 2 seconds of silence once stopped, and is silent then', async () => {
    const { inputs, columns, play, run, isRunning } = await openWave({ isPlaying: true })
    play(0.5)
    await run(500)

    inputs.isPlaying = false
    play(0)
    await run(1800)
    expect(await isRunning()).toBe(true)

    await run(300)
    expect(await isRunning()).toBe(false)
    expect(columns.value).toHaveLength(COLUMN_COUNT)
    expect(columns.value.every(({ before, after }) => before === 0 && after === 0)).toBe(true)
  })

  it('shows the mix only after the output latency', async () => {
    const { columns, play, run } = await openWave({ isPlaying: true })
    FakeAudioContext.current.outputLatency = 0.3
    play(0.5)

    await run(280)
    expect(columns.value).toEqual([])

    await run(220)
    expect(columns.value.length).toBeGreaterThan(10)
    expect(columns.value.length).toBeLessThanOrEqual(20)
    expect(columns.value.every(({ before }) => before === 0.5)).toBe(true)
  })

  it('follows a changed latency on the next measurement', async () => {
    const { columns, play, run } = await openWave({ isPlaying: true })
    play(0.5)
    await run(1000)
    const before = columns.value.length

    FakeAudioContext.current.outputLatency = 0.3
    await run(40)
    // 30 are held back, while up to 6 new ones came in
    expect(columns.value.length).toBeLessThanOrEqual(before - 24)

    FakeAudioContext.current.outputLatency = 0
    await run(40)
    expect(columns.value.length).toBeGreaterThan(before)
  })

  it('keeps running after stop until the columns held back are silent too', async () => {
    const { inputs, columns, play, run, isRunning } = await openWave({ isPlaying: true })
    FakeAudioContext.current.outputLatency = 1
    play(0.5)
    await run(500)

    inputs.isPlaying = false
    play(0)
    await run(2800)
    expect(await isRunning()).toBe(true)

    await run(300)
    expect(await isRunning()).toBe(false)
    expect(columns.value).toHaveLength(COLUMN_COUNT)
    expect(columns.value.every(({ before, after }) => before === 0 && after === 0)).toBe(true)
  })

  it('keeps running through silence while playing', async () => {
    const { run, isRunning } = await openWave({ isPlaying: true })

    await run(5000)

    expect(await isRunning()).toBe(true)
  })

  it('starts again on play', async () => {
    const { inputs, columns, play, run, isRunning } = await openWave()
    await run(3000)
    expect(await isRunning()).toBe(false)

    inputs.isPlaying = true
    await nextTick()
    play(0.5)
    await run(100)

    expect(await isRunning()).toBe(true)
    expect(columns.value[columns.value.length - 1]!.before).toBe(0.5)
  })

  it('does not measure when inactive, also not on play', async () => {
    const { inputs, columns, isRunning } = await openWave({ active: false })
    expect(await isRunning()).toBe(false)

    inputs.isPlaying = true
    await nextTick()

    expect(await isRunning()).toBe(false)
    expect(columns.value).toEqual([])
  })

  it('is empty when activated again', async () => {
    const { inputs, columns, play, run, isRunning } = await openWave({ isPlaying: true })
    play(0.5)
    await run(500)

    inputs.active = false
    await nextTick()
    expect(await isRunning()).toBe(false)

    play(0)
    inputs.active = true
    await nextTick()
    expect(columns.value).toEqual([])

    await run(100)
    expect(columns.value.length).toBeGreaterThan(0)
    expect(columns.value.every(({ before }) => before === 0)).toBe(true)
  })

  it('waits for the first play without creating an AudioContext', async () => {
    const { audioEngine, inputs, columns, isRunning, run } = await openWave({ started: false })
    await run(100)
    expect(await isRunning()).toBe(false)
    expect(columns.value).toEqual([])
    expect(FakeAudioContext.instances).toHaveLength(0)

    // Playing starts before the samples are loaded, so before there is anything to measure
    inputs.isPlaying = true
    await nextTick()
    expect(await isRunning()).toBe(true)
    expect(audioEngine.readMix()).toBeNull()
  })
})
