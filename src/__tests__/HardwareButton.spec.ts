import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import { tap } from './tap'

async function pointer(
  wrapper: ReturnType<typeof mount>,
  type: string,
  pointerId = 1,
): Promise<void> {
  wrapper.element.dispatchEvent(
    new PointerEvent(type, { pointerId, button: 0, bubbles: true, cancelable: true }),
  )
  await wrapper.vm.$nextTick()
}

describe('HardwareButton pressed look', () => {
  it('is not pressed before it is touched', () => {
    const wrapper = mount(HardwareButton)

    expect(wrapper.classes()).not.toContain('pressed')
  })

  it.each(['pointerup', 'pointercancel', 'pointerleave'])(
    'is pressed after pointerdown and released by %s',
    async (type) => {
      const wrapper = mount(HardwareButton)

      await pointer(wrapper, 'pointerdown')
      expect(wrapper.classes()).toContain('pressed')

      await pointer(wrapper, type)
      expect(wrapper.classes()).not.toContain('pressed')
    },
  )

  it.each(['pointerup', 'pointercancel', 'pointerleave'])(
    'stays pressed until the last finger is released by %s',
    async (type) => {
      const wrapper = mount(HardwareButton)

      await pointer(wrapper, 'pointerdown', 1)
      await pointer(wrapper, 'pointerdown', 2)
      await pointer(wrapper, type, 1)
      expect(wrapper.classes()).toContain('pressed')

      await pointer(wrapper, type, 2)
      expect(wrapper.classes()).not.toContain('pressed')
    },
  )

  it('does not stay pressed when the page was hidden before the finger lifted', async () => {
    const wrapper = mount(HardwareButton)
    await pointer(wrapper, 'pointerdown', 1)

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    visibility.mockRestore()
    await wrapper.vm.$nextTick()
    expect(wrapper.classes()).not.toContain('pressed')

    // The first finger's pointerup never came
    await pointer(wrapper, 'pointerdown', 2)
    expect(wrapper.classes()).toContain('pressed')
    await pointer(wrapper, 'pointerup', 2)
    expect(wrapper.classes()).not.toContain('pressed')
  })

  it('still calls the pointer listeners of its parent', async () => {
    const calls: string[] = []
    const wrapper = mount(HardwareButton, {
      attrs: {
        onPointerdown: () => calls.push('down'),
        onPointerup: () => calls.push('up'),
      },
    })

    await pointer(wrapper, 'pointerdown')
    await pointer(wrapper, 'pointerup')

    expect(calls).toEqual(['down', 'up'])
  })
})

describe('HardwareButton tap', () => {
  function mountButton(props: { hold?: boolean; momentary?: boolean } = {}) {
    const wrapper = mount(HardwareButton, { props })
    const button = wrapper.element as HTMLElement
    // jsdom has no pointer capture
    button.setPointerCapture = vi.fn()
    button.getBoundingClientRect = () => new DOMRect(0, 0, 100, 50)
    const send = (type: string, init: PointerEventInit = {}) =>
      button.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, ...init }))
    const click = (detail: number) => button.dispatchEvent(new MouseEvent('click', { detail }))
    const taps = () => wrapper.emitted('tap')?.length ?? 0
    return { button, send, click, taps }
  }

  it('taps when the finger lifts, without a click', () => {
    const { send, taps } = mountButton()

    send('pointerdown')
    expect(taps()).toBe(0)

    send('pointerup')
    expect(taps()).toBe(1)
  })

  it('does not tap again for the click that follows', async () => {
    const { button, click, taps } = mountButton()

    await tap(button)
    click(1)

    expect(taps()).toBe(1)
  })

  it('taps for a click without a pointer, as from the keyboard', () => {
    const { click, taps } = mountButton()

    click(0)

    expect(taps()).toBe(1)
  })

  it('does not tap when the finger lifts outside the button', () => {
    const { send, taps } = mountButton()

    send('pointerdown', { clientX: 90, clientY: 40 })
    send('pointerup', { clientX: 130, clientY: 40 })

    expect(taps()).toBe(0)
  })

  it.each(['pointercancel', 'pointerleave', 'lostpointercapture'])(
    'does not tap after %s',
    (type) => {
      const { send, taps } = mountButton()

      send('pointerdown')
      send(type)
      send('pointerup')

      expect(taps()).toBe(0)
    },
  )

  it('ignores the other mouse buttons', () => {
    const { send, taps } = mountButton()

    send('pointerdown', { button: 2 })
    send('pointerup', { button: 2 })

    expect(taps()).toBe(0)
  })

  it.each([
    ['first', 1, 2],
    ['second', 2, 1],
  ])('taps once for two fingers when the %s lifts first', (_, lifted, last) => {
    const { send, taps } = mountButton()

    send('pointerdown', { pointerId: 1 })
    send('pointerdown', { pointerId: 2 })
    send('pointerup', { pointerId: lifted })
    send('pointerup', { pointerId: last })

    expect(taps()).toBe(1)
  })

  it('can be tapped again after the page was hidden before the finger lifted', async () => {
    const { button, send, taps } = mountButton()
    send('pointerdown', { pointerId: 1 })

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    visibility.mockRestore()
    await tap(button, 2)

    expect(taps()).toBe(1)
  })

  it.each([{ hold: true }, { momentary: true }])('never taps with %o', async (props) => {
    const { button, click, taps } = mountButton(props)

    await tap(button)
    click(0)

    expect(taps()).toBe(0)
  })
})

describe('HardwareButton hold', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function mountHold(holdMs?: number) {
    const wrapper = mount(HardwareButton, { props: { hold: true, holdMs } })
    const button = wrapper.element as HTMLElement
    // jsdom has no pointer capture
    button.setPointerCapture = vi.fn()
    button.hasPointerCapture = vi.fn(() => true)
    button.releasePointerCapture = vi.fn()
    const filling = () => wrapper.classes().includes('holding')
    return { wrapper, button, filling }
  }

  it('captures the pointer and emits hold after 1 second, while still held', async () => {
    const { wrapper, button } = mountHold()

    await pointer(wrapper, 'pointerdown')
    expect(button.setPointerCapture).toHaveBeenCalledWith(1)
    vi.advanceTimersByTime(999)
    expect(wrapper.emitted('hold')).toBeUndefined()

    vi.advanceTimersByTime(1)
    expect(wrapper.emitted('hold')).toHaveLength(1)
  })

  it('can take a shorter hold, and fills over that time', async () => {
    const { wrapper } = mountHold(400)

    expect((wrapper.element as HTMLElement).style.getPropertyValue('--hold-duration')).toBe('400ms')
    await pointer(wrapper, 'pointerdown')
    vi.advanceTimersByTime(399)
    expect(wrapper.emitted('hold')).toBeUndefined()

    vi.advanceTimersByTime(1)
    expect(wrapper.emitted('hold')).toHaveLength(1)
  })

  it('does nothing when let go after 999 ms', async () => {
    const { wrapper } = mountHold()

    await pointer(wrapper, 'pointerdown')
    vi.advanceTimersByTime(999)
    await pointer(wrapper, 'pointerup')
    vi.advanceTimersByTime(5000)

    expect(wrapper.emitted('hold')).toBeUndefined()
  })

  it.each(['pointercancel', 'pointerleave', 'lostpointercapture'])(
    'does nothing after %s and resets the fill',
    async (type) => {
      const { wrapper, filling } = mountHold()

      await pointer(wrapper, 'pointerdown')
      vi.advanceTimersByTime(500)
      expect(filling()).toBe(true)

      await pointer(wrapper, type)
      expect(filling()).toBe(false)
      vi.advanceTimersByTime(5000)

      expect(wrapper.emitted('hold')).toBeUndefined()
    },
  )

  it('does nothing when the finger slides off, even with the pointer captured', async () => {
    const { wrapper, button, filling } = mountHold()
    button.getBoundingClientRect = () => new DOMRect(0, 0, 100, 50)
    const move = (clientX: number, clientY: number) =>
      button.dispatchEvent(
        new PointerEvent('pointermove', { pointerId: 1, clientX, clientY, bubbles: true }),
      )

    await pointer(wrapper, 'pointerdown')
    move(90, 40)
    await wrapper.vm.$nextTick()
    expect(filling()).toBe(true)

    move(130, 40)
    await wrapper.vm.$nextTick()
    expect(filling()).toBe(false)
    vi.advanceTimersByTime(5000)

    expect(wrapper.emitted('hold')).toBeUndefined()
  })

  it('emits only once per press', async () => {
    const { wrapper } = mountHold()

    await pointer(wrapper, 'pointerdown')
    vi.advanceTimersByTime(5000)
    await pointer(wrapper, 'pointerup')

    expect(wrapper.emitted('hold')).toHaveLength(1)

    await pointer(wrapper, 'pointerdown')
    vi.advanceTimersByTime(1000)

    expect(wrapper.emitted('hold')).toHaveLength(2)
  })

  it('neither restarts nor cancels the hold for a second finger', async () => {
    const { wrapper, button, filling } = mountHold()

    await pointer(wrapper, 'pointerdown', 1)
    vi.advanceTimersByTime(500)
    await pointer(wrapper, 'pointerdown', 2)
    await pointer(wrapper, 'pointerup', 2)
    expect(filling()).toBe(true)
    expect(wrapper.classes()).toContain('pressed')
    expect(button.setPointerCapture).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(499)
    expect(wrapper.emitted('hold')).toBeUndefined()
    vi.advanceTimersByTime(1)
    expect(wrapper.emitted('hold')).toHaveLength(1)

    vi.advanceTimersByTime(5000)
    expect(wrapper.emitted('hold')).toHaveLength(1)
  })

  it('fills while held and stops filling on release', async () => {
    const { wrapper, filling } = mountHold()
    expect(filling()).toBe(false)

    await pointer(wrapper, 'pointerdown')
    expect(filling()).toBe(true)

    await pointer(wrapper, 'pointerup')
    expect(filling()).toBe(false)
  })

  it('does not fill or emit hold without the hold prop', async () => {
    const wrapper = mount(HardwareButton)

    await pointer(wrapper, 'pointerdown')
    vi.advanceTimersByTime(2000)
    await wrapper.vm.$nextTick()

    expect(wrapper.classes()).not.toContain('holding')
    expect(wrapper.emitted('hold')).toBeUndefined()
  })
})

describe('HardwareButton momentary', () => {
  function mountMomentary() {
    const wrapper = mount(HardwareButton, { props: { momentary: true } })
    const button = wrapper.element as HTMLElement
    // jsdom has no pointer capture
    button.setPointerCapture = vi.fn()
    const emits = () => [
      wrapper.emitted('press')?.length ?? 0,
      wrapper.emitted('release')?.length ?? 0,
    ]
    const send = async (type: string, pointerId = 1, mouseButton = 0) => {
      button.dispatchEvent(new PointerEvent(type, { pointerId, button: mouseButton }))
      await wrapper.vm.$nextTick()
    }
    return { wrapper, button, emits, send }
  }

  it('emits press at once and release when the finger lifts, once each', async () => {
    const { wrapper, button, emits, send } = mountMomentary()

    await send('pointerdown')
    expect(emits()).toEqual([1, 0])
    expect(button.setPointerCapture).toHaveBeenCalledWith(1)
    expect(wrapper.classes()).toContain('pressed')

    // A browser also reports the lost capture and the leave after the finger lifts
    await send('pointerup')
    await send('lostpointercapture')
    await send('pointerleave')
    expect(emits()).toEqual([1, 1])
    expect(wrapper.classes()).not.toContain('pressed')
  })

  it('stays on when the finger slides off', async () => {
    const { wrapper, emits, send } = mountMomentary()

    await send('pointerdown')
    await send('pointermove')
    await send('pointerleave')

    expect(emits()).toEqual([1, 0])
    expect(wrapper.classes()).toContain('pressed')
  })

  it.each(['pointercancel', 'lostpointercapture'])('is released by %s', async (type) => {
    const { emits, send } = mountMomentary()

    await send('pointerdown')
    await send(type)

    expect(emits()).toEqual([1, 1])
  })

  it('ignores a second finger', async () => {
    const { wrapper, emits, send } = mountMomentary()

    await send('pointerdown', 1)
    await send('pointerdown', 2)
    await send('pointerup', 2)

    expect(emits()).toEqual([1, 0])
    expect(wrapper.classes()).toContain('pressed')
  })

  it('ignores the other mouse buttons', async () => {
    const { emits, send } = mountMomentary()

    await send('pointerdown', 1, 2)

    expect(emits()).toEqual([0, 0])
  })

  it('is released when it is removed while held', async () => {
    const onRelease = vi.fn()
    const wrapper = mount(HardwareButton, { props: { momentary: true }, attrs: { onRelease } })
    const button = wrapper.element as HTMLElement
    button.setPointerCapture = vi.fn()

    button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0 }))
    wrapper.unmount()

    expect(onRelease).toHaveBeenCalledTimes(1)
  })

  it('is released when the page is hidden, and can be pressed again', async () => {
    const { emits, send } = mountMomentary()
    await send('pointerdown', 1)

    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(emits()).toEqual([1, 0])

    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(emits()).toEqual([1, 1])

    await send('pointerdown', 2)
    expect(emits()).toEqual([2, 1])
    visibility.mockRestore()
  })
})
