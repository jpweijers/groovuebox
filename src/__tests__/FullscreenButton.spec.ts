import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useFullscreen } from '@vueuse/core'
import FullscreenButton from '@/components/FullscreenButton.vue'

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useFullscreen: vi.fn(),
}))

describe('FullscreenButton', () => {
  const isSupported = ref(true)
  const isFullscreen = ref(false)
  const toggle = vi.fn()

  /** Makes `matchMedia` match only the given queries. */
  function matchOnly(...queries: string[]) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: queries.includes(query),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      })),
    )
  }

  beforeEach(() => {
    isSupported.value = true
    isFullscreen.value = false
    toggle.mockReset()
    vi.mocked(useFullscreen).mockReturnValue({
      isSupported,
      isFullscreen,
      toggle,
    } as unknown as ReturnType<typeof useFullscreen>)
    matchOnly()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('toggles fullscreen when clicked', async () => {
    const wrapper = mount(FullscreenButton)

    await wrapper.get('button').trigger('click')

    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('shows what the next tap does: ⛶ outside fullscreen, ✕ inside', async () => {
    const wrapper = mount(FullscreenButton)
    const button = wrapper.get('button')

    expect(button.text()).toBe('⛶')
    expect(button.attributes('aria-label')).toBe('Enter fullscreen')

    isFullscreen.value = true
    await wrapper.vm.$nextTick()

    expect(button.text()).toBe('✕')
    expect(button.attributes('aria-label')).toBe('Exit fullscreen')
  })

  it('is not rendered when the Fullscreen API is not supported', () => {
    isSupported.value = false

    const wrapper = mount(FullscreenButton)

    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('is not rendered when the page runs as a standalone app', () => {
    matchOnly('(display-mode: standalone)')

    const wrapper = mount(FullscreenButton)

    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('is not rendered when the page runs as a fullscreen app', () => {
    matchOnly('(display-mode: fullscreen)')

    const wrapper = mount(FullscreenButton)

    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('stays rendered as ✕ in fullscreen it entered itself, where display-mode is fullscreen too', () => {
    // Chrome matches `(display-mode: fullscreen)` while the Fullscreen API is on as well.
    isFullscreen.value = true
    matchOnly('(display-mode: fullscreen)')

    const wrapper = mount(FullscreenButton)

    expect(wrapper.get('button').text()).toBe('✕')
  })
})
