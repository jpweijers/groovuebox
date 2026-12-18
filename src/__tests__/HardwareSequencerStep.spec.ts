import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import HardwareSequencerStep from '@/components/Hardware/HardwareSequencerStep.vue'

function pointer(target: Element, type: string, clientY: number): void {
  target.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, button: 0, clientY, bubbles: true, cancelable: true }),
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
})
