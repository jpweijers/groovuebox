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

  return { groovebox, wrapper, step, lit }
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

  it('groups the steps by beat, 4 by 4 and in order', async () => {
    const { groovebox, wrapper, step } = await mountSequencer()
    const beats = wrapper.findAll('.beat')
    const isActive = () => groovebox.state.value.tracks[0]!.steps.map(({ active }) => active)

    expect(beats.map((beat) => beat.findAll('.step').length)).toEqual([4, 4, 4, 4])
    expect(beats[1]!.findAll('.step-number').map((number) => number.text())).toEqual([
      '05',
      '06',
      '07',
      '08',
    ])

    const before = isActive()
    pointer(step(6), 'pointerdown', 100)
    pointer(step(6), 'pointerup', 100)
    expect(isActive()).toEqual(before.map((active, index) => (index === 6 ? !active : active)))
  })

  it('hides the step numbers only when compact', async () => {
    const { wrapper } = await mountSequencer()
    expect(wrapper.findAll('.step-number')).toHaveLength(16)

    await wrapper.setProps({ compact: true })
    expect(wrapper.findAll('.step-number')).toHaveLength(0)
    expect(wrapper.findAll('.step')).toHaveLength(16)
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

  describe('with another track selected while a step is held', () => {
    /** Step 0 is on for T01, held and then T05 is selected, where it has another velocity. */
    async function holdAndSelectT05(activeOnT05: boolean) {
      const { groovebox, wrapper, step } = await mountSequencer()
      const stepOf = (track: number) => groovebox.state.value.tracks[track]!.steps[0]!
      stepOf(4).active = activeOnT05
      stepOf(4).velocity = 0.4
      await nextTick()
      const held = step(0)
      const shown = () =>
        (wrapper.findAll('.step')[0]!.element as HTMLElement).style.getPropertyValue('--velocity')

      pointer(held, 'pointerdown', 100)
      groovebox.selectTrack(4)
      await nextTick()

      return { stepOf, held, shown }
    }

    it.each([true, false])('toggles the first track, step on for T05: %s', async (active) => {
      const { stepOf, held } = await holdAndSelectT05(active)

      pointer(held, 'pointerup', 100)
      expect(stepOf(0)).toEqual({ active: false, velocity: 1 })
      expect(stepOf(4)).toEqual({ active, velocity: 0.4 })

      // The next gesture is for the selected track
      pointer(held, 'pointerdown', 100)
      pointer(held, 'pointerup', 100)
      expect(stepOf(0).active).toBe(false)
      expect(stepOf(4).active).toBe(!active)
    })

    it.each([true, false])(
      'changes the velocity of the first track, step on for T05: %s',
      async (active) => {
        const { stepOf, held, shown } = await holdAndSelectT05(active)

        pointer(held, 'pointermove', 125)
        await nextTick()
        pointer(held, 'pointerup', 125)
        await nextTick()

        expect(stepOf(0)).toEqual({ active: true, velocity: 0.75 })
        expect(stepOf(4)).toEqual({ active, velocity: 0.4 })
        expect(shown()).toBe(active ? '40%' : '')
      },
    )

    it('still changes its own track after Clear All', async () => {
      const { groovebox, step } = await mountSequencer()
      const active = (track: number, index: number) =>
        groovebox.state.value.tracks[track]!.steps[index]!.active
      groovebox.selectTrack(4)
      await nextTick()
      const held = step(3)

      pointer(held, 'pointerdown', 100)
      groovebox.resetAllTracks()
      await nextTick()
      pointer(held, 'pointerup', 100)

      // Clear All selects T01 again
      expect([active(0, 3), active(4, 3)]).toEqual([false, true])
    })

    it('still changes the velocity on its own track after Clear All', async () => {
      const { groovebox, step } = await mountSequencer()
      const stepOf = (track: number) => groovebox.state.value.tracks[track]!.steps[3]!
      groovebox.selectTrack(4)
      stepOf(4).active = true
      await nextTick()
      const held = step(3)

      pointer(held, 'pointerdown', 100)
      groovebox.resetAllTracks()
      await nextTick()
      pointer(held, 'pointermove', 125)
      pointer(held, 'pointerup', 125)

      expect([stepOf(0).velocity, stepOf(4).velocity]).toEqual([1, 0.75])
    })
  })
})
