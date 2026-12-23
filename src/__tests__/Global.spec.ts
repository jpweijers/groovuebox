import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { PRESETS } from '@/domain/presets.ts'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'

beforeEach(() => {
  vi.resetModules()
  installFakeWebAudio()
  installFakeTickWorker()
  installFakeStorage()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function pointer(target: Element, type: string, clientY: number): void {
  target.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, button: 0, clientY, bubbles: true, cancelable: true }),
  )
}

async function mountGlobal() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Global } = await import('@/components/Groovebox/Global.vue')

  const groovebox = useGroovebox()
  const { state } = groovebox
  groovebox.setBpm(90)

  const wrapper = mount(Global)
  const knob = wrapper.get('.knob').element as HTMLElement
  // jsdom has no pointer capture
  knob.setPointerCapture = vi.fn()
  knob.hasPointerCapture = vi.fn(() => true)
  knob.releasePointerCapture = vi.fn()

  return { groovebox, state, knob }
}

describe('Global tempo knob', () => {
  it('drags the tempo up and keeps it after release', async () => {
    const { state, knob } = await mountGlobal()

    pointer(knob, 'pointerdown', 100)
    pointer(knob, 'pointermove', 75)
    expect(state.value.tempo).toBe(130)

    pointer(knob, 'pointerup', 75)
    expect(state.value.tempo).toBe(130)
  })

  function doubleTap(knob: Element): void {
    for (let tap = 0; tap < 2; tap++) {
      pointer(knob, 'pointerdown', 75)
      pointer(knob, 'pointerup', 75)
    }
  }

  it("returns to the preset's tempo on a double tap", async () => {
    const { state, knob } = await mountGlobal()

    pointer(knob, 'pointerdown', 100)
    pointer(knob, 'pointermove', 75)
    pointer(knob, 'pointerup', 75)
    expect(state.value.tempo).toBe(130)

    doubleTap(knob)
    expect(state.value.tempo).toBe(PRESETS[0]!.tempo)
  })

  it('returns to the tempo of another preset once that is chosen', async () => {
    const { groovebox, state, knob } = await mountGlobal()

    groovebox.nextPreset()
    groovebox.setBpm(200)
    await nextTick()
    expect(PRESETS[1]!.tempo).not.toBe(PRESETS[0]!.tempo)

    doubleTap(knob)
    expect(state.value.tempo).toBe(PRESETS[1]!.tempo)
  })
})

describe('Global Clear All and Reset', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  async function mountWrecked() {
    const { useGroovebox } = await import('@/composables/useGroovebox.ts')
    const { default: Global } = await import('@/components/Groovebox/Global.vue')

    const groovebox = useGroovebox()
    groovebox.setBpm(150)
    const kick = () => groovebox.state.value.tracks[0]!
    groovebox.toggleStep(kick().id, 1)

    const wrapper = mount(Global)
    const button = (label: string) => {
      const element = wrapper.findAll('button').find((found) => found.text() === label)!
        .element as HTMLElement
      // jsdom has no pointer capture
      element.setPointerCapture = vi.fn()
      element.hasPointerCapture = vi.fn(() => true)
      element.releasePointerCapture = vi.fn()
      return element
    }
    const activeKickSteps = () =>
      kick()
        .steps.map((step, index) => (step.active ? index : -1))
        .filter((index) => index >= 0)

    return { state: groovebox.state, button, activeKickSteps }
  }

  function tap(target: Element): void {
    pointer(target, 'pointerdown', 0)
    pointer(target, 'pointerup', 0)
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  }

  function holdFor(target: Element, ms: number): void {
    pointer(target, 'pointerdown', 0)
    vi.advanceTimersByTime(ms)
    pointer(target, 'pointerup', 0)
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  }

  it.each(['Clear All', 'Reset'])('does nothing on a tap of %s', async (label) => {
    const { state, button, activeKickSteps } = await mountWrecked()

    tap(button(label))
    holdFor(button(label), 499)

    expect(state.value.tempo).toBe(150)
    expect(activeKickSteps()).toEqual([1])
  })

  it('clears everything after holding Clear All for half a second', async () => {
    const { state, button, activeKickSteps } = await mountWrecked()

    holdFor(button('Clear All'), 500)

    expect(state.value.tempo).toBe(PRESETS[0]!.tempo)
    expect(activeKickSteps()).toEqual([])
  })

  it('brings back the starting groove after holding Reset for half a second', async () => {
    const { state, button, activeKickSteps } = await mountWrecked()

    holdFor(button('Reset'), 500)

    expect(state.value.tempo).toBe(PRESETS[0]!.tempo)
    expect(activeKickSteps()).toEqual([0, 7, 10])
  })
})

describe('Global Play and Stop', () => {
  it('plays on a tap of Play, lights it, and stops on a tap of Stop', async () => {
    const { useGroovebox } = await import('@/composables/useGroovebox.ts')
    const { default: Global } = await import('@/components/Groovebox/Global.vue')
    const { default: HardwareButton } = await import('@/components/Hardware/HardwareButton.vue')
    const { state } = useGroovebox()
    const wrapper = mount(Global)
    const button = (label: string) =>
      wrapper.findAllComponents(HardwareButton).find((found) => found.text().includes(label))!

    await button('PLAY').trigger('click')
    expect(state.value.isPlaying).toBe(true)
    expect(button('PLAY').props('active')).toBe(true)

    await button('STOP').trigger('click')
    expect(state.value.isPlaying).toBe(false)
    expect(button('PLAY').props('active')).toBe(false)
  })
})
