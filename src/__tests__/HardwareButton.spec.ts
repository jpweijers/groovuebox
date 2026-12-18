import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import HardwareButton from '@/components/Hardware/HardwareButton.vue'

async function pointer(wrapper: ReturnType<typeof mount>, type: string): Promise<void> {
  wrapper.element.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, button: 0, bubbles: true, cancelable: true }),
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
