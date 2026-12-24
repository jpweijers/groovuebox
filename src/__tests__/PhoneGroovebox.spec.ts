import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRESETS } from '@/domain/presets.ts'
import { installFakeStorage, installFakeWebAudio } from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'
import { tap } from './tap'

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
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function mountPhone() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: PhoneGroovebox } = await import('@/components/Groovebox/PhoneGroovebox.vue')

  const groovebox = useGroovebox()
  const wrapper = mount(PhoneGroovebox)

  /** The button with this text or label. */
  const button = (label: string) =>
    wrapper
      .findAll('button')
      .find((found) => found.text() === label || found.attributes('aria-label') === label)!
  const tapOn = (label: string) => tap(button(label).element)
  const isLit = (label: string) => button(label).find('.active').exists()

  return { wrapper, groovebox, state: groovebox.state, button, tapOn, isLit }
}

function pointer(target: Element, type: string, clientX: number, clientY = 20): void {
  target.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, button: 0, clientX, clientY, bubbles: true }),
  )
}

describe('PhoneGroovebox top bar', () => {
  it('plays and stops', async () => {
    const { state, tapOn, isLit } = await mountPhone()

    await tapOn('PLAY')
    expect(state.value.isPlaying).toBe(true)
    expect(isLit('PLAY')).toBe(true)

    await tapOn('■ STOP')
    expect(state.value.isPlaying).toBe(false)
    expect(isLit('PLAY')).toBe(false)
  })

  it('changes the preset with the arrows', async () => {
    const { wrapper, state, tapOn } = await mountPhone()

    await tapOn('Next preset')
    expect(state.value.preset).toBe('House')
    expect(wrapper.text()).toContain('House')

    await tapOn('Previous preset')
    expect(state.value.preset).toBe('Boom Bap')
  })

  it('goes 20 BPM faster when the tempo is dragged 40 px to the right', async () => {
    const { wrapper, groovebox, state } = await mountPhone()
    groovebox.setBpm(90)
    await nextTick()
    const tempo = wrapper.get('.tempo .tempo__value')
    expect(tempo.text()).toBe('90')

    pointer(tempo.element, 'pointerdown', 100)
    pointer(tempo.element, 'pointermove', 140)
    pointer(tempo.element, 'pointerup', 140)
    await nextTick()

    expect(state.value.tempo).toBe(110)
    expect(tempo.text()).toBe('110')
  })

  it("brings back the preset's tempo on a double tap on the tempo", async () => {
    const { wrapper, groovebox, state } = await mountPhone()
    groovebox.setBpm(150)
    await nextTick()
    const tempo = wrapper.get('.tempo .tempo__value').element

    for (let taps = 0; taps < 2; taps++) {
      pointer(tempo, 'pointerdown', 100)
      pointer(tempo, 'pointerup', 100)
    }

    expect(state.value.tempo).toBe(PRESETS[0]!.tempo)
  })
})

describe('PhoneGroovebox tracks', () => {
  it('marks only the selected track, also when others are lit because they are muted', async () => {
    const { wrapper, groovebox, state, tapOn, isLit } = await mountPhone()
    const marked = () => wrapper.findAll('.outline-selected .selected').map((found) => found.text())
    expect(marked()).toEqual(['T01'])

    groovebox.toggleMute(state.value.tracks[1]!.id)
    await tapOn('T03')

    expect(groovebox.selectedTrack.value.type).toBe('closedHat')
    expect(isLit('T02')).toBe(true)
    expect(marked()).toEqual(['T03'])
  })
})

describe('PhoneGroovebox Sound and steps', () => {
  it('toggles a step of the selected track', async () => {
    const { wrapper, state, tapOn } = await mountPhone()
    const isActive = () => state.value.tracks[3]!.steps[6]!.active
    await tapOn('T04')
    const before = isActive()

    await tap(wrapper.findAll('.step')[6]!.element)

    expect(isActive()).toBe(!before)
  })

  it('has the compact display, knobs and steps', async () => {
    const { wrapper, tapOn, isLit } = await mountPhone()

    await tapOn('Mix')

    expect(isLit('Mix')).toBe(true)
    expect(wrapper.find('.parameters.compact').exists()).toBe(true)
    expect(wrapper.find('.sequencer.compact').exists()).toBe(true)
  })
})

describe('PhoneGroovebox Perform', () => {
  async function openPerform() {
    const phone = await mountPhone()
    await phone.tapOn('Perform')
    return phone
  }

  it('takes the place of Sound, and goes away again', async () => {
    const { wrapper, tapOn, isLit } = await openPerform()
    const sound = wrapper.get<HTMLElement>('.parameters').element
    expect(wrapper.find('.perform').exists()).toBe(true)
    expect(sound.style.display).toBe('none')
    expect([isLit('Sound'), isLit('Perform')]).toEqual([false, true])

    await tapOn('Sound')

    expect(wrapper.find('.perform').exists()).toBe(false)
    expect(sound.style.display).toBe('')
    expect([isLit('Sound'), isLit('Perform')]).toEqual([true, false])
  })

  it('shows the number and sample of the selected track, also after a new selection', async () => {
    const { wrapper, groovebox, tapOn } = await openPerform()
    const strip = () => [wrapper.get('.strip__number').text(), wrapper.get('.strip__name').text()]
    const sample = () => groovebox.selectedTrack.value.sampleUrl.split('/').pop()
    expect(strip()).toEqual(['01', sample()])

    await tapOn('T03')

    expect(strip()).toEqual(['03', sample()])
  })

  it('shows half the bars of the waveform', async () => {
    const { wrapper, tapOn } = await openPerform()
    await vi.advanceTimersByTimeAsync(1000)

    const strip = wrapper.findAll('.strip .bars i')
    expect(wrapper.findAll('.parameters .bars i')).toHaveLength(0)
    expect(strip.length).toBeGreaterThan(0)

    await tapOn('Sound')
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.findAll('.parameters .bars i')).toHaveLength(strip.length * 2)
  })

  it('lights up as much of the waveform as the hit has gone by', async () => {
    const { wrapper, groovebox, state } = await openPerform()
    await vi.advanceTimersByTimeAsync(1000)
    /** The part of the bars that is lit, from the left. */
    const litPart = () => {
      const bars = wrapper.findAll('.strip .bars i')
      return bars.filter((bar) => !bar.classes('dim')).length / bars.length
    }
    expect(litPart()).toBe(1)

    const now = performance.now()
    state.value.currentHits[groovebox.selectedTrack.value.id] = {
      pitch: 0,
      attack: 2,
      hold: 0,
      decay: 2000,
      startedAt: now,
      presetTempo: 100,
      speed: 1,
      speedSince: now,
      playedBefore: 0,
    }

    // The fake sample lasts 100 ms
    for (const part of [0.25, 0.5, 0.75]) {
      await vi.advanceTimersByTimeAsync(25)
      // A frame of 16 ms behind at most
      expect(litPart()).toBeLessThanOrEqual(part + 0.01)
      expect(litPart()).toBeGreaterThan(part - 0.17)
    }
  })

  it.each([
    ['Fill', 'fill'],
    ['Repeat', 'repeat'],
    ['Throw', 'throw'],
    ['Tape', 'tape'],
  ])('holds %s until the finger lifts', async (label, name) => {
    const { state, button } = await openPerform()

    pointer(button(label).element, 'pointerdown', 0)
    expect(state.value.heldButtons).toEqual([name])

    pointer(button(label).element, 'pointerup', 0)
    expect(state.value.heldButtons).toEqual([])
  })

  it('mutes and solos the selected track', async () => {
    const { groovebox, state, tapOn, isLit } = await openPerform()
    await tapOn('T02')
    const track = () => state.value.tracks[1]!

    await tapOn('Mute')
    expect(track().muted).toBe(true)
    expect(isLit('Mute')).toBe(true)

    await tapOn('Solo')
    expect(groovebox.isTrackSoloed(track().id)).toBe(true)
    expect(isLit('Solo')).toBe(true)
  })

  it('turns the DJ filter, and shows its value', async () => {
    const { wrapper, state } = await openPerform()
    const value = () => wrapper.get('.filter__value').text()
    const neutral = value()
    const knob = wrapper.get('.filter .knob').element

    pointer(knob, 'pointerdown', 0, 100)
    pointer(knob, 'pointermove', 0, 60)
    pointer(knob, 'pointerup', 0, 60)
    await nextTick()

    expect(state.value.master.djFilter).toBeGreaterThan(0)
    expect(value()).not.toBe(neutral)
  })

  it('leaves the page that was open in Sound open', async () => {
    const { tapOn, isLit } = await mountPhone()
    await tapOn('CRUSH')

    await tapOn('Perform')
    await tapOn('Sound')

    expect(isLit('CRUSH')).toBe(true)
  })
})

describe('PhoneGroovebox menu', () => {
  async function openMenu() {
    const phone = await mountPhone()
    // The starting groove has no steps to clear
    await tap(phone.wrapper.findAll('.step')[0]!.element)
    await phone.tapOn('Menu')
    const isOpen = () => phone.wrapper.find('.menu').exists()
    expect(isOpen()).toBe(true)

    async function holdFor(label: string, ms: number): Promise<void> {
      const { element } = phone.button(label)
      pointer(element, 'pointerdown', 0, 0)
      vi.advanceTimersByTime(ms)
      pointer(element, 'pointerup', 0, 0)
      await nextTick()
    }

    const activeSteps = () =>
      phone.state.value.tracks.flatMap(({ steps }) => steps.filter(({ active }) => active)).length

    return { ...phone, isOpen, holdFor, activeSteps }
  }

  it('clears all after a hold, and closes', async () => {
    const { isOpen, holdFor, activeSteps } = await openMenu()
    expect(activeSteps()).toBeGreaterThan(0)

    await holdFor('Clear All', 500)

    expect(activeSteps()).toBe(0)
    expect(isOpen()).toBe(false)
  })

  it('goes back to the starting groove after a hold, and closes', async () => {
    const { groovebox, state, isOpen, holdFor } = await openMenu()
    groovebox.setBpm(150)

    await holdFor('Reset', 500)

    expect(state.value.tempo).toBe(PRESETS[0]!.tempo)
    expect(isOpen()).toBe(false)
  })

  it('does nothing on a short tap on Clear All', async () => {
    const { isOpen, holdFor, activeSteps } = await openMenu()
    const before = activeSteps()

    await holdFor('Clear All', 100)

    expect(activeSteps()).toBe(before)
    expect(isOpen()).toBe(true)
  })

  it('closes on a tap outside it', async () => {
    const { wrapper, isOpen } = await openMenu()

    await tap(wrapper.get('.backdrop').element)

    expect(isOpen()).toBe(false)
  })

  it('closes on a second tap on •••', async () => {
    const { tapOn, isOpen } = await openMenu()

    await tapOn('Menu')

    expect(isOpen()).toBe(false)
  })
})
