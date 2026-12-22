import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import HardwareSequencerStep from '@/components/Hardware/HardwareSequencerStep.vue'

function pointer(
  target: Element,
  type: string,
  clientY: number,
  init: PointerEventInit = {},
): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      button: 0,
      clientY,
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  )
}

function mountStep() {
  const wrapper = mount(HardwareSequencerStep, {
    props: { active: true, velocity: 0.5, current: false, stepNumber: 1 },
  })
  const step = wrapper.get('.step').element as HTMLElement
  // jsdom has no pointer capture
  step.setPointerCapture = vi.fn()
  step.hasPointerCapture = vi.fn(() => true)
  step.releasePointerCapture = vi.fn()

  const velocityShown = () => step.style.getPropertyValue('--velocity')

  return { wrapper, step, velocityShown }
}

describe('HardwareSequencerStep', () => {
  it('toggles on a tap', () => {
    const { wrapper, step } = mountStep()

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointerup', 100)

    expect(wrapper.emitted('toggle')).toHaveLength(1)
    expect(wrapper.emitted('changeVelocity')).toBeUndefined()
  })

  it('changes the velocity on a drag', () => {
    const { wrapper, step } = mountStep()

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointermove', 75)
    pointer(step, 'pointerup', 75)

    expect(wrapper.emitted('changeVelocity')).toEqual([[0.75]])
    expect(wrapper.emitted('toggle')).toBeUndefined()
  })

  it.each(['pointercancel', 'lostpointercapture'])('does nothing on a tap ended by %s', (type) => {
    const { wrapper, step } = mountStep()

    pointer(step, 'pointerdown', 100)
    pointer(step, type, 100)

    expect(wrapper.emitted('toggle')).toBeUndefined()
    expect(wrapper.emitted('changeVelocity')).toBeUndefined()
  })

  it.each(['pointercancel', 'lostpointercapture'])(
    'drops a drag ended by %s and shows the old velocity again',
    async (type) => {
      const { wrapper, step, velocityShown } = mountStep()

      pointer(step, 'pointerdown', 100)
      pointer(step, 'pointermove', 75)
      await wrapper.vm.$nextTick()
      expect(velocityShown()).toBe('75%')

      pointer(step, type, 75)
      await wrapper.vm.$nextTick()

      expect(wrapper.emitted('toggle')).toBeUndefined()
      expect(wrapper.emitted('changeVelocity')).toBeUndefined()
      expect(velocityShown()).toBe('50%')
    },
  )

  it('ignores a pointerup after a cancel', () => {
    const { wrapper, step } = mountStep()

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointercancel', 100)
    pointer(step, 'pointerup', 100)

    expect(wrapper.emitted('toggle')).toBeUndefined()
  })

  it('ignores a button other than the main one', () => {
    const { wrapper, step } = mountStep()

    pointer(step, 'pointerdown', 100, { button: 2 })
    pointer(step, 'pointerup', 100, { button: 2 })

    expect(wrapper.emitted('toggle')).toBeUndefined()
  })

  it('still toggles when the finger moves less than 4 px', () => {
    const { wrapper, step } = mountStep()

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointermove', 97)
    pointer(step, 'pointerup', 97)

    expect(wrapper.emitted('toggle')).toHaveLength(1)
    expect(wrapper.emitted('changeVelocity')).toBeUndefined()
  })

  it('has no velocity to drag while it is off: a drag toggles it', async () => {
    const { wrapper, step } = mountStep()
    await wrapper.setProps({ active: false })

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointermove', 50)
    pointer(step, 'pointerup', 50)

    expect(wrapper.emitted('toggle')).toHaveLength(1)
    expect(wrapper.emitted('changeVelocity')).toBeUndefined()
  })

  it('ignores a second finger', () => {
    const { wrapper, step } = mountStep()
    const second = { pointerId: 2 }

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointermove', 20, second)
    pointer(step, 'pointercancel', 20, second)
    pointer(step, 'pointermove', 75)
    pointer(step, 'pointerup', 75)

    expect(wrapper.emitted('changeVelocity')).toEqual([[0.75]])
  })

  it('follows a new velocity, but not during a drag', async () => {
    const { wrapper, step, velocityShown } = mountStep()

    await wrapper.setProps({ velocity: 0.6 })
    expect(velocityShown()).toBe('60%')

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointermove', 80)
    await wrapper.setProps({ velocity: 0.1 })
    expect(velocityShown()).toBe('80%')
  })

  it('only releases the pointer when it still has it', () => {
    const { step } = mountStep()
    vi.mocked(step.hasPointerCapture).mockReturnValue(false)

    pointer(step, 'pointerdown', 100)
    pointer(step, 'pointerup', 100)

    expect(step.releasePointerCapture).not.toHaveBeenCalled()
  })
})
