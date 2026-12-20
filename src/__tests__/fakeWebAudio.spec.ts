import { describe, expect, it } from 'vitest'
import { FakeAudioContext, FakeParam } from './fakeWebAudio'

describe('FakeParam', () => {
  it('records scheduled events and keeps the last value', () => {
    const param = new FakeParam(1)
    param.setValueAtTime(0.5, 1)
    param.setTargetAtTime(0.4, 2, 0.1)
    param.linearRampToValueAtTime(0.3, 3)
    param.exponentialRampToValueAtTime(0.2, 4)

    expect(param.events).toEqual([
      { method: 'setValueAtTime', value: 0.5, time: 1 },
      { method: 'setTargetAtTime', value: 0.4, time: 2 },
      { method: 'linearRampToValueAtTime', value: 0.3, time: 3 },
      { method: 'exponentialRampToValueAtTime', value: 0.2, time: 4 },
    ])
    expect(param.value).toBe(0.2)
  })

  it('cancelScheduledValues removes the events from that time on', () => {
    const param = new FakeParam(1)
    param.setValueAtTime(1, 1)
    param.exponentialRampToValueAtTime(0.1, 2)
    param.setValueAtTime(0, 3)
    param.cancelScheduledValues(2)

    expect(param.events.map((event) => event.time)).toEqual([1])
  })
})

describe('FakeAudioContext convolvers', () => {
  it('createConvolver returns a node with a buffer and records it in convolvers', () => {
    const context = new FakeAudioContext()
    expect(context.convolvers).toEqual([])

    const convolver = context.createConvolver()
    expect(convolver.buffer).toBeNull()
    convolver.buffer = {}

    expect(context.convolvers).toEqual([convolver])
    expect(context.createConvolver()).not.toBe(convolver)
    expect(context.convolvers).toHaveLength(2)
  })
})

describe('FakeAudioContext filters and distortions', () => {
  it('records every biquad filter and every waveshaper it creates', () => {
    const context = new FakeAudioContext()
    expect(context.filters).toEqual([])
    expect(context.distortions).toEqual([])

    const filter = context.createBiquadFilter()
    const distortion = context.createWaveShaper()

    expect(context.filters).toEqual([filter])
    expect(context.distortions).toEqual([distortion])
    expect(filter.frequency).toBeDefined()
    expect(filter.Q).toBeDefined()
  })
})
