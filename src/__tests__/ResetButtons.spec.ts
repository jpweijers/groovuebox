import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  installFakeWebAudio()
  installFakeTickWorker()
  installFakeStorage()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function mountResetButtons() {
  const { default: ResetButtons } = await import('@/components/Groovebox/ResetButtons.vue')
  const wrapper = mount(ResetButtons)

  /** Puts a finger on the button for `ms`, then lifts it. */
  function holdFor(label: string, ms: number): void {
    const button = wrapper.findAll('button').find((found) => found.text() === label)!
      .element as HTMLElement
    // jsdom has no pointer capture
    button.setPointerCapture = vi.fn()
    button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0 }))
    vi.advanceTimersByTime(ms)
    button.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, button: 0 }))
  }

  return { wrapper, holdFor }
}

describe('ResetButtons', () => {
  it.each(['Clear All', 'Reset'])('emits done after a hold of %s', async (label) => {
    const { wrapper, holdFor } = await mountResetButtons()

    holdFor(label, 500)

    expect(wrapper.emitted('done')).toHaveLength(1)
  })

  it.each(['Clear All', 'Reset'])('does not emit done after a short tap of %s', async (label) => {
    const { wrapper, holdFor } = await mountResetButtons()

    holdFor(label, 499)

    expect(wrapper.emitted('done')).toBeUndefined()
  })
})
