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

/** The page goes off screen or comes back, as when switching to another app. */
function changeVisibility(state: DocumentVisibilityState): void {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
  visibility.mockRestore()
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

  it('ignores a second finger that comes down on a held knob', () => {
    const { knob, values } = mountEncoder()
    const second = { pointerId: 2 }

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 90)
    expect(values()).toEqual([58])

    pointer(knob, 'pointerdown', 10, 200, second)
    pointer(knob, 'pointermove', 10, 150, second)
    pointer(knob, 'pointerup', 10, 150, second)
    vi.advanceTimersToNextFrame()
    expect(knob.setPointerCapture).toHaveBeenCalledTimes(1)
    expect(values()).toEqual([58])

    // The first finger goes on from where it started
    pointer(knob, 'pointermove', 10, 75)
    pointer(knob, 'pointerup', 10, 75)
    expect(last(values())).toBe(70)

    // Once it has let go, another finger can turn the knob
    pointer(knob, 'pointerdown', 10, 100, second)
    pointer(knob, 'pointermove', 10, 90, second)
    pointer(knob, 'pointerup', 10, 90, second)
    expect(knob.setPointerCapture).toHaveBeenLastCalledWith(2)
    expect(last(values())).toBe(78)
  })

  it('is let go when the page is hidden, so that another finger can turn it', () => {
    const { knob, values } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 90)
    pointer(knob, 'pointermove', 10, 75)
    changeVisibility('hidden')
    vi.advanceTimersToNextFrame()
    pointer(knob, 'pointermove', 10, 60)
    expect(values()).toEqual([58])

    // The first finger's pointerup never came. The value given to the knob is still 50
    pointer(knob, 'pointerdown', 10, 100, { pointerId: 2 })
    pointer(knob, 'pointermove', 10, 75, { pointerId: 2 })
    expect(last(values())).toBe(70)
  })

  it('stays held when the page becomes visible', () => {
    const { knob, values } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100)
    changeVisibility('visible')
    pointer(knob, 'pointermove', 10, 75)

    expect(values()).toEqual([70])
  })

  it('emits grab once at the start of a gesture', () => {
    const { wrapper, knob } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointerdown', 10, 100, { pointerId: 2 })
    pointer(knob, 'pointermove', 10, 75)
    pointer(knob, 'pointerup', 10, 75)

    expect(wrapper.emitted('grab')).toHaveLength(1)
  })

  it('starts the next drag from the value it is given, when that changed during a drag', async () => {
    const { wrapper, knob, values } = mountEncoder()

    pointer(knob, 'pointerdown', 10, 100)
    await wrapper.setProps({ modelValue: 20 })
    pointer(knob, 'pointermove', 10, 75)
    pointer(knob, 'pointerup', 10, 75)
    expect(values()).toEqual([70])
    await nextTick()

    vi.advanceTimersByTime(1000)
    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 90)
    expect(last(values())).toBe(28)
  })

  it('turns two knobs at the same time, each with its own finger', () => {
    const one = mountEncoder()
    const two = mountEncoder()
    const second = { pointerId: 2 }

    pointer(one.knob, 'pointerdown', 10, 100)
    pointer(two.knob, 'pointerdown', 10, 100, second)
    pointer(one.knob, 'pointermove', 10, 75)
    pointer(two.knob, 'pointermove', 10, 125, second)
    pointer(one.knob, 'pointerup', 10, 75)
    pointer(two.knob, 'pointerup', 10, 125, second)

    expect(one.values()).toEqual([70])
    expect(two.values()).toEqual([30])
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

describe('HardwareEncoder release', () => {
  it.each([
    ['a drag', (knob: HTMLElement) => drag(knob)],
    ['a tap', (knob: HTMLElement) => tap(knob)],
    [
      'a pointercancel',
      (knob: HTMLElement) => {
        pointer(knob, 'pointerdown', 10, 100)
        pointer(knob, 'pointercancel', 10, 100)
      },
    ],
    [
      'the page being hidden',
      (knob: HTMLElement) => {
        pointer(knob, 'pointerdown', 10, 100)
        changeVisibility('hidden')
        // The finger lifts after all
        pointer(knob, 'pointerup', 10, 100)
      },
    ],
  ])('emits release once after %s', (_, gesture) => {
    const { wrapper, knob } = mountEncoder()

    gesture(knob)

    expect(wrapper.emitted('grab')).toHaveLength(1)
    expect(wrapper.emitted('release')).toHaveLength(1)
  })

  it('emits release after the last value', () => {
    const order: string[] = []
    const wrapper = mount(HardwareEncoder, {
      props: {
        modelValue: 50,
        defaultValue: 50,
        'onUpdate:modelValue': (value: number) => order.push(String(value)),
        onRelease: () => order.push('release'),
      },
    })
    const knob = wrapper.get('.knob').element as HTMLElement
    Object.assign(knob, { setPointerCapture: vi.fn(), hasPointerCapture: () => false })

    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointermove', 10, 90)
    pointer(knob, 'pointermove', 10, 75)
    pointer(knob, 'pointerup', 10, 75)

    expect(order).toEqual(['58', '70', 'release'])
  })

  it('does not emit release for a second finger, or without a gesture', () => {
    const { wrapper, knob } = mountEncoder()

    changeVisibility('hidden')
    pointer(knob, 'pointerup', 10, 100)
    pointer(knob, 'pointerdown', 10, 100)
    pointer(knob, 'pointerdown', 10, 100, { pointerId: 2 })
    pointer(knob, 'pointerup', 10, 100, { pointerId: 2 })

    expect(wrapper.emitted('release')).toBeUndefined()
  })
})

describe('HardwareEncoder with something else than a knob', () => {
  function mountWithSlot() {
    const wrapper = mount(HardwareEncoder, {
      props: { modelValue: 50, defaultValue: 50 },
      slots: { default: '<b class="number">50</b>' },
    })
    const target = wrapper.get('.number').element.parentElement!
    Object.assign(target, {
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => false,
    })
    const values = () => wrapper.emitted('update:modelValue')?.map(([value]) => value) ?? []

    return { wrapper, target, values }
  }

  it('shows the slot instead of the drawn knob', () => {
    const { wrapper } = mountWithSlot()

    expect(wrapper.text()).toBe('50')
    expect(wrapper.find('.knob').exists()).toBe(false)
    expect(wrapper.find('i').exists()).toBe(false)
  })

  it('still turns on a drag and resets on a double tap', () => {
    const { target, values } = mountWithSlot()

    drag(target)
    expect(last(values())).toBe(70)

    vi.advanceTimersByTime(1000)
    tap(target)
    tap(target)
    expect(last(values())).toBe(50)
  })
})

describe('HardwareEncoder drag direction and distance', () => {
  function turnTo(props: { horizontal?: boolean; dragDistance?: number }, x: number, y: number) {
    const { wrapper, knob, values } = mountEncoder()
    return wrapper.setProps(props).then(() => {
      pointer(knob, 'pointerdown', 100, 100)
      pointer(knob, 'pointermove', x, y)
      return values()
    })
  }

  it('goes up to the right and down to the left when horizontal', async () => {
    expect(await turnTo({ horizontal: true }, 125, 100)).toEqual([70])
    expect(await turnTo({ horizontal: true }, 75, 100)).toEqual([30])
  })

  it('ignores the other direction', async () => {
    expect(await turnTo({ horizontal: true }, 100, 50)).toEqual([])
    expect(await turnTo({}, 150, 100)).toEqual([])
  })

  it('takes dragDistance pixels for the full range', async () => {
    // From 50, the other half of the range is half of the distance
    expect(await turnTo({ dragDistance: 400 }, 100, 60)).toEqual([60])
    expect(await turnTo({ horizontal: true, dragDistance: 400 }, 140, 100)).toEqual([60])
  })
})
