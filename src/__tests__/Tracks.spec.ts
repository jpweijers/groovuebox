import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  installFakeWebAudio()
  installFakeStorage()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function pointer(target: Element, type: string): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      button: 0,
      clientY: 0,
      bubbles: true,
      cancelable: true,
    }),
  )
}

function holdFor(target: Element, ms: number): void {
  pointer(target, 'pointerdown')
  vi.advanceTimersByTime(ms)
  pointer(target, 'pointerup')
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

async function mountTracks() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Tracks } = await import('@/components/Groovebox/Tracks.vue')

  const groovebox = useGroovebox()
  const wrapper = mount(Tracks)
  const button = (label: string) => {
    const element = wrapper
      .findAll('button')
      .find((found) => found.attributes('aria-label') === label)!.element as HTMLElement
    // jsdom has no pointer capture
    element.setPointerCapture = vi.fn()
    element.hasPointerCapture = vi.fn(() => true)
    element.releasePointerCapture = vi.fn()
    return element
  }
  const lcd = () => wrapper.get('.preset .display').text()

  return { state: groovebox.state, button, lcd }
}

describe('Tracks preset picker', () => {
  it('shows the current preset', async () => {
    const { lcd } = await mountTracks()

    expect(lcd()).toBe('Boom Bap')
  })

  it.each(['Previous preset', 'Next preset'])('does nothing on a tap of %s', async (label) => {
    const { state, button, lcd } = await mountTracks()

    button(label).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    holdFor(button(label), 399)
    await nextTick()

    expect(state.value.preset).toBe('Boom Bap')
    expect(lcd()).toBe('Boom Bap')
  })

  it('goes to the next preset after holding Next preset for 0.4 seconds', async () => {
    const { state, button, lcd } = await mountTracks()

    holdFor(button('Next preset'), 400)
    await nextTick()

    expect(state.value.preset).toBe('House')
    expect(lcd()).toBe('House')
  })

  it('goes to the previous preset after holding Previous preset for 0.4 seconds', async () => {
    const { state, button, lcd } = await mountTracks()

    holdFor(button('Previous preset'), 400)
    await nextTick()

    expect(state.value.preset).toBe('Drum & Bass')
    expect(lcd()).toBe('Drum & Bass')
  })
})
