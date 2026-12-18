import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { fitScale, useFitScale } from '@/composables/useFitScale.ts'

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useElementSize: vi.fn(),
}))

describe('fitScale', () => {
  it('is 1 when there is room enough, and never larger', () => {
    expect(fitScale({ width: 1180, height: 640 }, { width: 1180, height: 640 })).toBe(1)
    expect(fitScale({ width: 2560, height: 1440 }, { width: 1180, height: 640 })).toBe(1)
  })

  it('is limited by the height', () => {
    expect(fitScale({ width: 844, height: 340 }, { width: 1180, height: 640 })).toBe(340 / 640)
  })

  it('is limited by the width', () => {
    expect(fitScale({ width: 590, height: 800 }, { width: 1180, height: 640 })).toBe(590 / 1180)
  })

  it('is 1 when any size is 0', () => {
    const natural = { width: 1180, height: 640 }
    const available = { width: 844, height: 340 }
    expect(fitScale({ width: 0, height: 340 }, natural)).toBe(1)
    expect(fitScale({ width: 844, height: 0 }, natural)).toBe(1)
    expect(fitScale(available, { width: 0, height: 640 })).toBe(1)
    expect(fitScale(available, { width: 1180, height: 0 })).toBe(1)
  })
})

describe('useFitScale', () => {
  /** Makes the mocked `useElementSize` measure each element as given. */
  function measure(sizes: Map<unknown, { width: number; height: number }>) {
    vi.mocked(useElementSize).mockImplementation((target) => {
      const size = sizes.get(target) ?? { width: 0, height: 0 }
      return { width: ref(size.width), height: ref(size.height), stop: () => {} }
    })
  }

  it('scales the device to fit the scene, and gives its scaled size', () => {
    const scene = ref<HTMLElement | null>(null)
    const device = ref<HTMLElement | null>(null)
    measure(
      new Map([
        [scene, { width: 844, height: 340 }],
        [device, { width: 1180, height: 640 }],
      ]),
    )

    const { scale, width, height } = useFitScale(scene, device)

    expect(scale.value).toBe(340 / 640)
    expect(width.value).toBe(1180 * (340 / 640))
    expect(height.value).toBe(340)
  })

  it('is scale 1 at the natural size before anything is measured', () => {
    const scene = ref<HTMLElement | null>(null)
    const device = ref<HTMLElement | null>(null)
    measure(new Map())

    const { scale, width, height } = useFitScale(scene, device)

    expect(scale.value).toBe(1)
    expect(width.value).toBe(0)
    expect(height.value).toBe(0)
  })
})
