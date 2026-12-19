import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { useWakeLock } from '@vueuse/core'
import { useKiosk } from '@/composables/useKiosk.ts'

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useWakeLock: vi.fn(),
}))

describe('useKiosk', () => {
  const sentinel = ref<{ released: boolean } | null>(null)
  const request = vi.fn()
  let wrapper: VueWrapper | undefined

  beforeEach(() => {
    sentinel.value = null
    request.mockReset().mockResolvedValue(undefined)
    vi.mocked(useWakeLock).mockReturnValue({
      sentinel,
      request,
    } as unknown as ReturnType<typeof useWakeLock>)
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  /** Mounts a component that calls `useKiosk()`, as `App.vue` does. */
  async function mountKiosk() {
    wrapper = mount(
      defineComponent({
        setup() {
          useKiosk()
          return () => null
        },
      }),
    )
    await flushPromises()
  }

  function dispatch(type: string) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    document.dispatchEvent(event)
    return event
  }

  it('requests the screen wake lock on mount', async () => {
    await mountKiosk()

    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('screen')
  })

  it('requests the wake lock again on a pointerdown while it is missing', async () => {
    await mountKiosk()
    request.mockClear()

    dispatch('pointerdown')

    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('screen')
  })

  it('does not request the wake lock on a pointerdown while it is held', async () => {
    await mountKiosk()
    sentinel.value = { released: false }
    request.mockClear()

    dispatch('pointerdown')

    expect(request).not.toHaveBeenCalled()
  })

  it('requests the wake lock again on every pointerdown after the system released it', async () => {
    await mountKiosk()
    sentinel.value = { released: false }
    dispatch('pointerdown')
    sentinel.value = { released: true }
    request.mockClear()

    dispatch('pointerdown')
    dispatch('pointerdown')

    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenCalledWith('screen')
  })

  it('still mounts when the wake lock request fails', async () => {
    request.mockRejectedValue(new Error('NotAllowedError'))

    await mountKiosk()
    request.mockClear().mockResolvedValue(undefined)
    dispatch('pointerdown')

    expect(request).toHaveBeenCalledWith('screen')
  })

  it('prevents the iOS pinch gesture and the long-press menu', async () => {
    await mountKiosk()

    expect(dispatch('gesturestart').defaultPrevented).toBe(true)
    expect(dispatch('contextmenu').defaultPrevented).toBe(true)
  })
})
