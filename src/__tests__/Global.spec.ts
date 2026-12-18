import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'

beforeEach(() => {
  vi.resetModules()
  installFakeWebAudio()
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

  const { state } = useGroovebox()
  state.value.tempo = 90

  const wrapper = mount(Global)
  const knob = wrapper.get('.knob').element as HTMLElement
  // jsdom has no pointer capture
  knob.setPointerCapture = vi.fn()
  knob.hasPointerCapture = vi.fn(() => true)
  knob.releasePointerCapture = vi.fn()

  return { state, knob }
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

  it('returns to 90 on a double tap', async () => {
    const { state, knob } = await mountGlobal()

    pointer(knob, 'pointerdown', 100)
    pointer(knob, 'pointermove', 75)
    pointer(knob, 'pointerup', 75)
    expect(state.value.tempo).toBe(130)

    pointer(knob, 'pointerdown', 75)
    pointer(knob, 'pointerup', 75)
    pointer(knob, 'pointerdown', 75)
    pointer(knob, 'pointerup', 75)
    expect(state.value.tempo).toBe(90)
  })
})
