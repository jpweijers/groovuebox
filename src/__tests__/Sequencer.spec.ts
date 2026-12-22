import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'

beforeEach(() => {
  vi.resetModules()
  installFakeWebAudio()
  installFakeTickWorker()
  installFakeStorage()
})

afterEach(() => vi.unstubAllGlobals())

function pointer(target: Element, type: string, clientY: number): void {
  target.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, button: 0, clientY, bubbles: true, cancelable: true }),
  )
}

async function mountSequencer() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Sequencer } = await import('@/components/Groovebox/Sequencer.vue')

  const groovebox = useGroovebox()
  // A new groovebox has no steps
  groovebox.resetToStartingGroove()
  const wrapper = mount(Sequencer)
  const step = (index: number) => {
    const element = wrapper.findAll('.step')[index]!.element as HTMLElement
    // jsdom has no pointer capture
    element.setPointerCapture = vi.fn()
    element.hasPointerCapture = vi.fn(() => true)
    element.releasePointerCapture = vi.fn()
    return element
  }
  /** The numbers of the lit steps, counted from 0. */
  const lit = () =>
    wrapper.findAll('.led').flatMap((led, index) => (led.classes('on') ? [index] : []))

  return { groovebox, step, lit }
}

describe('Sequencer', () => {
  it('shows the steps of the selected track', async () => {
    const { groovebox, lit } = await mountSequencer()
    const activeSteps = (track: number) =>
      groovebox.state.value.tracks[track]!.steps.flatMap(({ active }, index) =>
        active ? [index] : [],
      )
    expect(activeSteps(1)).not.toEqual(activeSteps(0))
    expect(lit()).toEqual(activeSteps(0))

    groovebox.selectTrack(1)
    await nextTick()

    expect(lit()).toEqual(activeSteps(1))
  })

  it('toggles a step of only the selected track on a tap', async () => {
    const { groovebox, step, lit } = await mountSequencer()
    groovebox.selectTrack(1)
    await nextTick()
    const before = JSON.parse(JSON.stringify(groovebox.state.value.tracks))

    pointer(step(3), 'pointerdown', 100)
    pointer(step(3), 'pointerup', 100)
    await nextTick()

    before[1].steps[3].active = !before[1].steps[3].active
    expect(groovebox.state.value.tracks).toEqual(before)
    expect(lit().includes(3)).toBe(before[1].steps[3].active)
  })

  it('sets the velocity of the dragged step, and leaves it on', async () => {
    const { groovebox, step } = await mountSequencer()
    const steps = () => groovebox.state.value.tracks[0]!.steps
    expect(steps()[0]).toEqual({ active: true, velocity: 1 })
    const others = JSON.parse(JSON.stringify(steps().slice(1)))

    pointer(step(0), 'pointerdown', 100)
    pointer(step(0), 'pointermove', 125)
    pointer(step(0), 'pointerup', 125)

    expect(steps()[0]).toEqual({ active: true, velocity: 0.75 })
    expect(steps().slice(1)).toEqual(others)
  })
})
