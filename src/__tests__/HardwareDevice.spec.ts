import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import HardwareDevice from '@/components/Hardware/HardwareDevice.vue'
import { useFitScale } from '@/composables/useFitScale.ts'

// The real composable, unless a test gives another result
vi.mock('@/composables/useFitScale.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/composables/useFitScale.ts')>()
  return { ...actual, useFitScale: vi.fn(actual.useFitScale) }
})

describe('HardwareDevice fit', () => {
  it('scales the device and gives the wrapper its scaled size', () => {
    vi.mocked(useFitScale).mockReturnValueOnce({
      scale: computed(() => 0.5),
      width: computed(() => 590),
      height: computed(() => 320),
    })

    const wrapper = mount(HardwareDevice)
    const device = wrapper.get<HTMLElement>('.device').element
    const fit = wrapper.get<HTMLElement>('.fit').element

    expect(device.style.transform).toBe('scale(0.5)')
    expect(fit.style.width).toBe('590px')
    expect(fit.style.height).toBe('320px')
  })

  it('is not scaled when nothing is measured, as in jsdom', () => {
    const wrapper = mount(HardwareDevice)

    expect(wrapper.get<HTMLElement>('.device').element.style.transform).toBe('scale(1)')
  })
})

describe('HardwareDevice header', () => {
  it('shows the version the app was built as', () => {
    const wrapper = mount(HardwareDevice)

    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+(\+(\d+\.)?[0-9a-f]+(-dirty)?)?$/)
    expect(wrapper.get('.header').text()).toContain(`v${__APP_VERSION__}`)
  })
})
