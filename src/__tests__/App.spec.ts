import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import App from '../App.vue'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'
import { tap } from './tap'

enableAutoUnmount(afterEach)

describe('App', () => {
  it('mounts renders properly', () => {
    const wrapper = mount(App)
    expect(wrapper).toBeDefined()
  })

  it('has no Tools details and no BPM Calculator', () => {
    const wrapper = mount(App)
    expect(wrapper.find('details').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Tools')
    expect(wrapper.text()).not.toContain('BPM Calculator')
  })
})

describe('App with several fingers', () => {
  // jsdom has no pointer capture
  const capture = {
    setPointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
    releasePointerCapture: vi.fn(),
  }

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
    installFakeWebAudio()
    installFakeTickWorker()
    installFakeStorage()
    Object.assign(HTMLElement.prototype, capture)
  })

  afterEach(() => {
    for (const name of Object.keys(capture)) Reflect.deleteProperty(HTMLElement.prototype, name)
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  async function send(target: Element, type: string, pointerId: number, clientY = 0) {
    target.dispatchEvent(
      new PointerEvent(type, { pointerId, button: 0, clientY, bubbles: true, cancelable: true }),
    )
    await nextTick()
  }

  /** The whole panel, with finger 1 on the PAN knob of T01. */
  async function holdPanKnob() {
    const { useGroovebox } = await import('@/composables/useGroovebox.ts')
    const { default: FreshApp } = await import('../App.vue')
    const { state } = useGroovebox()
    const wrapper = mount(FreshApp)
    const button = (label: string) =>
      wrapper.findAll('button').find((found) => found.text().endsWith(label))!.element
    const step = (index: number) => wrapper.findAll('.step')[index]!.element

    await tap(button('Mix'))
    const row = wrapper
      .findAll('.encoder-row')
      .find((found) => (found.element as HTMLElement).style.display !== 'none')!
    const knob = row.findAll('.knob')[1]!.element
    const pans = () => state.value.tracks.map(({ pan }) => pan)
    expect(pans()[0]).toBe(0)
    await send(knob, 'pointerdown', 1, 125)

    /** Finger 1 turns on to `pan`: only T01 follows. The full range, -1 to 1, is 125 px. */
    async function expectTurnTo(pan: number) {
      const others = pans().slice(1)
      await send(knob, 'pointermove', 1, 125 - pan * 62.5)
      vi.advanceTimersToNextFrame()
      expect(pans()).toEqual([pan, ...others])
      expect(knob.classList).toContain('dragging')
    }

    return { state, button, step, knob, expectTurnTo }
  }

  it('keeps turning a held knob while other fingers use the rest of the panel', async () => {
    const { state, button, step, knob, expectTurnTo } = await holdPanKnob()
    await expectTurnTo(0.1)

    await tap(button('PLAY'), 2)
    expect(state.value.isPlaying).toBe(true)
    await expectTurnTo(0.2)

    await tap(button('STOP'), 2)
    expect(state.value.isPlaying).toBe(false)
    await expectTurnTo(0.3)

    await tap(button('T05'), 2)
    expect(state.value.selectedTrack).toBe(4)
    await expectTurnTo(0.4)

    await tap(step(3), 3)
    expect(state.value.tracks.map(({ steps }) => steps[3]!.active).indexOf(true)).toBe(4)
    await expectTurnTo(0.5)

    await send(button('Fill'), 'pointerdown', 4)
    expect(state.value.heldButtons).toEqual(['fill'])
    await expectTurnTo(0.6)
    await send(button('Fill'), 'pointerup', 4)
    expect(state.value.heldButtons).toEqual([])
    await expectTurnTo(0.7)

    await send(button('Clear All'), 'pointerdown', 2)
    await expectTurnTo(0.8)
    vi.advanceTimersByTime(500)
    await send(button('Clear All'), 'pointerup', 2)
    expect(state.value.tracks[4]!.steps[3]!.active).toBe(false)
    expect(state.value.tracks[0]!.pan).toBe(0)
    await expectTurnTo(0.9)

    await send(knob, 'pointerup', 1, 125 - 0.9 * 62.5)
    expect(knob.classList).not.toContain('dragging')
  })

  it('holds FILL and THROW until their own finger lets go, while a knob turns', async () => {
    const { state, button, expectTurnTo } = await holdPanKnob()

    await send(button('Fill'), 'pointerdown', 2)
    await send(button('Throw'), 'pointerdown', 3)
    await expectTurnTo(0.2)
    expect(state.value.heldButtons).toEqual(['fill', 'throw'])

    await send(button('Fill'), 'pointerup', 2)
    await expectTurnTo(0.4)
    expect(state.value.heldButtons).toEqual(['throw'])

    await send(button('Throw'), 'pointerup', 3)
    await expectTurnTo(0.6)
    expect(state.value.heldButtons).toEqual([])
  })
})
