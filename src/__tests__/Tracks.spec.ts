import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'
import { tap as tapElement } from './tap'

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

    await tapElement(button('Next preset'))

    expect(state.value.preset).toBe('House')
    expect(lcd()).toBe('House')
  })

  it('goes to the previous preset on a tap of Previous preset', async () => {
    const { state, button, lcd } = await mountTracks()

    await tapElement(button('Previous preset'))

    expect(state.value.preset).toBe('Christmas')
    expect(lcd()).toBe('Christmas')
  })
})

describe('Tracks buttons', () => {
  async function mountButtons() {
    const { useGroovebox } = await import('@/composables/useGroovebox.ts')
    const { default: Tracks } = await import('@/components/Groovebox/Tracks.vue')
    const { default: HardwareButton } = await import('@/components/Hardware/HardwareButton.vue')

    const groovebox = useGroovebox()
    const wrapper = mount(Tracks)
    const button = (label: string) =>
      wrapper.findAllComponents(HardwareButton).find((found) => found.text() === label)!
    /** The color of a button's backlight, or null when it is off. */
    const light = (label: string) => {
      const { active, color } = button(label).props()
      return active ? color : null
    }
    const tap = (label: string) => tapElement(button(label).element)

    return { groovebox, light, tap }
  }

  it('selects the tapped track', async () => {
    const { groovebox, light, tap } = await mountButtons()
    expect([light('T01'), light('T03')]).toEqual(['green', null])

    await tap('T03')

    expect(groovebox.selectedTrack.value.type).toBe('closedHat')
    expect([light('T01'), light('T03')]).toEqual([null, 'green'])
  })

  it('mutes only the selected track, which stays blue when another is selected', async () => {
    const { groovebox, light, tap } = await mountButtons()
    const muted = () => groovebox.state.value.tracks.map((track) => track.muted)

    await tap('T02')
    await tap('Mute')
    expect(muted()).toEqual([false, true, false, false, false, false, false, false])
    expect(light('Mute')).toBe('blue')

    await tap('T01')
    expect(light('T02')).toBe('blue')
    expect(light('Mute')).toBeNull()

    await tap('T02')
    await tap('Mute')
    expect(muted()).not.toContain(true)
  })

  it('solos one track at a time, and red wins from blue on a muted track', async () => {
    const { light, tap } = await mountButtons()

    await tap('Mute')
    await tap('Solo')
    expect([light('T01'), light('Solo')]).toEqual(['red', 'red'])

    await tap('T02')
    await tap('Solo')
    expect([light('T01'), light('T02')]).toEqual(['blue', 'red'])

    await tap('Solo')
    expect([light('T02'), light('Solo')]).toEqual(['green', null])
  })
})

describe('Tracks performance buttons', () => {
  it.each([
    ['Fill', 'fill'],
    ['Repeat', 'repeat'],
    ['Throw', 'throw'],
    ['Tape', 'tape'],
  ])('holds %s while pressed and is lit meanwhile', async (label, name) => {
    const { useGroovebox } = await import('@/composables/useGroovebox.ts')
    const { default: Tracks } = await import('@/components/Groovebox/Tracks.vue')
    const { state } = useGroovebox()
    const wrapper = mount(Tracks)
    const found = wrapper.findAll('button').find((entry) => entry.text() === label)!
    const button = found.element as HTMLElement
    button.setPointerCapture = vi.fn()

    button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0 }))
    await nextTick()
    expect(state.value.heldButtons).toEqual([name])
    expect(found.find('.active.backlight-amber').exists()).toBe(true)

    button.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, button: 0 }))
    await nextTick()
    expect(state.value.heldButtons).toEqual([])
    expect(found.find('.active').exists()).toBe(false)
  })
})
