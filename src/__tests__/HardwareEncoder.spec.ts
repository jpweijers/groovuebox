import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function pointer(
  target: Element,
  type: string,
  clientX: number,
  clientY: number,
  init: PointerEventInit = {},
): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      button: 0,
      clientX,
      clientY,
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  )
}

function mountEncoder(props: { min?: number; max?: number; mode?: 'log' | 'linear' } = {}) {
  const wrapper = mount(HardwareEncoder, {
    props: { modelValue: 50, defaultValue: 50, ...props },
  })
  const knob = wrapper.get('.knob').element as HTMLElement
  // jsdom has no pointer capture
  knob.setPointerCapture = vi.fn()
  knob.hasPointerCapture = vi.fn(() => true)
  knob.releasePointerCapture = vi.fn()

  const values = () => wrapper.emitted('update:modelValue')?.map(([value]) => value) ?? []

  return { wrapper, knob, values }
}

function last(values: unknown[]): unknown {
  return values[values.length - 1]
}

function tap(knob: HTMLElement, x = 10, y = 10): void {
  pointer(knob, 'pointerdown', x, y)
  pointer(knob, 'pointerup', x, y)
}

function drag(knob: HTMLElement): void {
  pointer(knob, 'pointerdown', 10, 100)
  pointer(knob, 'pointermove', 10, 75)
  pointer(knob, 'pointerup', 10, 75)
}

describe('HardwareEncoder double tap', () => {
  it('resets to the default value on a double tap', () => {
    const { knob, values } = mountEncoder()

    drag(knob)
    expect(last(values())).toBe(70)

    vi.advanceTimersByTime(1000)
    tap(knob)
    vi.advanceTimersByTime(200)
    tap(knob)

    expect(last(values())).toBe(50)
  })

  it('does not reset on a single tap', () => {
    const { knob, values } = mountEncoder()

    tap(knob)

    expect(values()).toEqual([])
  })

  it('does not reset when the second tap comes later than 300 ms', () => {
    const { knob, values } = mountEncoder()

    drag(knob)
    vi.advanceTimersByTime(1000)
    tap(knob)
    vi.advanceTimersByTime(301)
    tap(knob)

    expect(last(values())).toBe(70)
  })

  it('does not reset when the second tap is more than 10 px away', () => {
    const { knob, values } = mountEncoder()

    drag(knob)
    vi.advanceTimersByTime(1000)
    tap(knob, 10, 10)
    vi.advanceTimersByTime(100)
    tap(knob, 10, 21)

    expect(last(values())).toBe(70)
  })

  it('does not reset when a tap is followed by a drag', () => {
    const { knob, values } = mountEncoder()

    vi.advanceTimersByTime(1000)
    tap(knob, 10, 100)
    vi.advanceTimersByTime(100)
    drag(knob)

    expect(last(values())).toBe(70)
  })

  it('does not count a drag as the first tap of a double tap', () => {
    const { knob, values } = mountEncoder()

    drag(knob)
    vi.advanceTimersByTime(100)
    tap(knob, 10, 75)

    expect(last(values())).toBe(70)
  })

  it('needs a new pair of taps for a second reset', () => {
    const { knob, values } = mountEncoder()

    vi.advanceTimersByTime(1000)
    tap(knob)
    tap(knob)
    expect(values()).toEqual([50])

    drag(knob)
    tap(knob)
    expect(last(values())).toBe(70)
  })
})

describe('HardwareEncoder while turning', () => {
  /** Five moves within one frame, from 50 to 58, 62, 66, 70 and 74. */
  function turnFast(knob: HTMLElement): void {
    pointer(knob, 'pointerdown', 10, 100)
    for (const y of [90, 85, 80, 75, 70]) pointer(knob, 'pointermove', 10, y)
  }

  it('emits once at once and once after a frame with the latest value, turning on every move', async () => {
    const { knob, values } = mountEncoder()

    turnFast(knob)
    expect(values()).toEqual([58])
    await nextTick()
    expect(knob.style.getPropertyValue('--knob-angle')).toBe('75deg')

    vi.advanceTimersToNextFrame()
    expect(values()).toEqual([58, 74])

    vi.advanceTimersToNextFrame()
    expect(values()).toEqual([58, 74])
  })

  it('emits a pending value at once on pointerup', () => {
    const { knob, values } = mountEncoder()

    turnFast(knob)
    pointer(knob, 'pointerup', 10, 70)
    expect(values()).toEqual([58, 74])

    vi.advanceTimersToNextFrame()
    expect(values()).toEqual([58, 74])
  })

  it('drops a pending value on pointercancel', () => {
    const { knob, values } = mountEncoder()

    turnFast(knob)
    pointer(knob, 'pointercancel', 10, 70)
    vi.advanceTimersToNextFrame()

    expect(values()).toEqual([58])
  })
})

describe('HardwareEncoder drag', () => {
  it('multiplies the value by the same factor per distance in log mode', () => {
    // From 50, a fifth of the full drag is a fifth of the way from 1 to 10,000 in powers: 10 ** 0.8
    const { knob, values } = mountEncoder({ min: 1, max: 10_000, mode: 'log' })

    drag(knob)

    expect(last(values())).toBe(Math.round(50 * 10 ** 0.8))
  })

  it('ignores a button other than the main one', () => {
    const { knob, values } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100, { button: 2 })
    pointer(knob, 'pointermove', 10, 75)

    expect(knob.setPointerCapture).not.toHaveBeenCalled()
    expect(values()).toEqual([])
  })

  it('does not turn on a move of less than 4 px', () => {
    const { knob, values } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 97)

    expect(values()).toEqual([])
  })

  it('ignores a second finger', () => {
    const { knob, values } = mountEncoder()
    const second = { pointerId: 2 }

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 20, second)
    pointer(knob, 'pointerup', 10, 20, second)
    pointer(knob, 'pointercancel', 10, 20, second)
    expect(values()).toEqual([])

    // The first finger still turns the knob
    pointer(knob, 'pointermove', 10, 75)
    expect(values()).toEqual([70])
  })

  it('does not jump back when an older value arrives during the drag', async () => {
    const { wrapper, knob, values } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 90)
    pointer(knob, 'pointermove', 10, 70)
    await wrapper.setProps({ modelValue: 58 })
    pointer(knob, 'pointerup', 10, 70)
    expect(values()).toEqual([58, 74])

    // The next drag goes on from 74
    vi.advanceTimersByTime(1000)
    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 90)
    expect(last(values())).toBe(82)
  })

  it('only releases the pointer when it still has it', () => {
    const { knob } = mountEncoder()

    drag(knob)
    expect(knob.releasePointerCapture).toHaveBeenCalledTimes(1)

    vi.mocked(knob.hasPointerCapture).mockReturnValue(false)
    drag(knob)
    expect(knob.releasePointerCapture).toHaveBeenCalledTimes(1)
  })
})
