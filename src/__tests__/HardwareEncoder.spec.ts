import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function pointer(target: Element, type: string, clientX: number, clientY: number): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      button: 0,
      clientX,
      clientY,
      bubbles: true,
      cancelable: true,
    }),
  )
}

function mountEncoder() {
  const wrapper = mount(HardwareEncoder, {
    props: { modelValue: 50, defaultValue: 50 },
  })
  const knob = wrapper.get('.knob').element as HTMLElement
  // jsdom has no pointer capture
  knob.setPointerCapture = vi.fn()
  knob.hasPointerCapture = vi.fn(() => true)
  knob.releasePointerCapture = vi.fn()

  const values = () => wrapper.emitted('update:modelValue')?.map(([value]) => value) ?? []

  return { knob, values }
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
