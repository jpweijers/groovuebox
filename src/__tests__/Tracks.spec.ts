import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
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

async function mountTracks() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Tracks } = await import('@/components/Groovebox/Tracks.vue')

  const groovebox = useGroovebox()
  const wrapper = mount(Tracks)
  const button = (label: string) => {
    return wrapper.findAll('button').find((found) => found.attributes('aria-label') === label)!
      .element as HTMLElement
  }
  const lcd = () => wrapper.get('.preset .display').text()

  return { state: groovebox.state, button, lcd }
}

describe('Tracks preset picker', () => {
  it('shows the current preset', async () => {
    const { lcd } = await mountTracks()

    expect(lcd()).toBe('Boom Bap')
  })

  it('goes to the next preset on a tap of Next preset', async () => {
    const { state, button, lcd } = await mountTracks()

    button('Next preset').click()
    await nextTick()

    expect(state.value.preset).toBe('House')
    expect(lcd()).toBe('House')
  })

  it('goes to the previous preset on a tap of Previous preset', async () => {
    const { state, button, lcd } = await mountTracks()

    button('Previous preset').click()
    await nextTick()

    expect(state.value.preset).toBe('Drum & Bass')
    expect(lcd()).toBe('Drum & Bass')
  })
})
