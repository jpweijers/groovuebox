import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BAR_COUNT } from '@/audio/waveform.ts'
import { FakeAudioContext, installFakeStorage, installFakeWebAudio } from './fakeWebAudio'

beforeEach(() => {
  vi.resetModules()
  installFakeWebAudio()
  installFakeStorage()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// [setting, saved value, value to turn the knob to], in knob order per page
const PAGES: Record<string, ([string, number, number] | null)[]> = {
  Mix: [
    ['volume', 0.11, 0.5],
    ['pan', 0.12, 0.5],
    ['reverb', 0.13, 0.5],
  ],
  'Sound I': [
    ['pitch', 3, 5],
    ['filter', 1234, 999],
    ['decay', 777, 888],
    ['distortion', 0.14, 0.5],
  ],
  'Sound II': [
    ['delay', 0.15, 0.5],
    ['delayFeedback', 0.16, 0.5],
  ],
  CRUSH: [
    ['bitDepth', 9, 4],
    ['sampleRateReduction', 21, 8],
  ],
  Timing: [
    ['swing', 61, 55],
    null, // swing division, tested below
    ['offset', 17, 20],
  ],
  COMP: [
    ['threshold', -33, -20],
    ['ratio', 7, 9],
    ['attack', 0.18, 0.5],
    ['release', 0.19, 0.6],
  ],
}

async function openPage(page: string) {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Parameters } = await import('@/components/Groovebox/Parameters.vue')
  const { default: HardwareEncoder } = await import('@/components/Hardware/HardwareEncoder.vue')

  const { state } = useGroovebox()
  const settings = (page === 'COMP'
    ? state.value.compression
    : state.value.tracks[0]!) as unknown as Record<string, unknown>
  for (const knob of PAGES[page]!) if (knob) settings[knob[0]] = knob[1]

  const wrapper = mount(Parameters)
  const button = wrapper.findAll('button').find((candidate) => candidate.text().trim() === page)!
  await button.trigger('click')

  const row = wrapper
    .findAll('.encoder-row')
    .find((candidate) => (candidate.element as HTMLElement).style.display !== 'none')!
  const knobs = row.findAllComponents(HardwareEncoder)

  return { wrapper, settings, knobs, snapshot: () => JSON.parse(JSON.stringify(settings)) }
}

async function openWaveformDisplay() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Parameters } = await import('@/components/Groovebox/Parameters.vue')
  const groovebox = useGroovebox()
  const wrapper = mount(Parameters)
  await flushPromises()

  /** The heights of the bars, in percent. */
  const bars = () =>
    wrapper
      .findAll('.wave i')
      .map((bar) => Number.parseFloat((bar.element as HTMLElement).style.height))
  return { wrapper, groovebox, bars }
}

// The fake sample is a steady 0.5. The first bars are still in the attack
const MIDDLE = BAR_COUNT / 2

/** What `dimmed()` is when all bars are dim, or when none is. */
const allBars = (dim: boolean) => Array.from({ length: BAR_COUNT }, () => dim)

describe('Parameters', () => {
  const cases = Object.entries(PAGES).flatMap(([page, knobs]) =>
    knobs.flatMap((knob, index) =>
      knob ? [{ page, setting: knob[0], saved: knob[1], next: knob[2], index }] : [],
    ),
  )

  it.each(cases)('$page: $setting knob reads and changes only $setting', async (knobCase) => {
    const { page, setting, saved, next, index } = knobCase
    const { knobs, snapshot } = await openPage(page)
    const before = snapshot()

    expect(knobs[index]!.props('modelValue')).toBe(saved)
    knobs[index]!.vm.$emit('update:modelValue', next)

    expect(snapshot()).toEqual({ ...before, [setting]: next })
  })

  it.each([
    {
      page: 'Sound II',
      setting: 'delayDivision',
      index: 2,
      choices: ['1/4', '1/8', '1/8T', '1/16'],
    },
    { page: 'Timing', setting: 'swingDivision', index: 1, choices: [8, 16] },
  ])('$page: $setting knob covers every choice', async ({ page, setting, index, choices }) => {
    const { settings, knobs } = await openPage(page)
    const knob = knobs[index]!
    const chosen = []

    for (let value = knob.props('min')!; value <= knob.props('max')!; value++) {
      knob.vm.$emit('update:modelValue', value)
      chosen.push(settings[setting])
    }

    expect(chosen).toEqual(choices)
  })

  it('shows the settings of the open page, with units', async () => {
    const { wrapper } = await openPage('COMP')

    expect(wrapper.findAll('.display__params span').map((param) => param.text())).toEqual([
      'THRESHOLD-33dB',
      'RATIO7x',
      'ATTACK0.18s',
      'RELEASE0.19s',
    ])
  })

  describe('waveform', () => {
    const openDisplay = openWaveformDisplay

    it('shows 254 bars of the selected track at its volume', async () => {
      const { groovebox, bars } = await openDisplay()
      groovebox.state.value.tracks[0]!.volume = 1
      groovebox.state.value.tracks[1]!.volume = 0.5
      await flushPromises()

      expect(bars()).toHaveLength(254)
      expect(bars()[MIDDLE]).toBeCloseTo(50)

      groovebox.selectTrack(1)
      await flushPromises()
      expect(bars()[MIDDLE]).toBeCloseTo(25)

      groovebox.state.value.tracks[1]!.volume = 1
      await flushPromises()
      expect(bars()[MIDDLE]).toBeCloseTo(50)
    })

    it('is empty for a track without a sample', async () => {
      const { groovebox, bars } = await openDisplay()

      groovebox.selectTrack(6)
      await flushPromises()

      expect(groovebox.selectedTrack.value.name).toBe('Track 7')
      expect(bars()).toEqual([])
    })

    it('is empty when the sample cannot be loaded, without an error', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('offline'))
      const { bars } = await openDisplay()

      expect(bars()).toEqual([])
    })

    it('loads only the selected track at first', async () => {
      await openDisplay()

      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })

  describe('compression curve', () => {
    const THRESHOLD = 0
    const RATIO = 1
    const ATTACK = 2
    const RELEASE = 3

    it('replaces the bars on the COMP page, with a diagonal for no compression', async () => {
      const { wrapper } = await openPage('COMP')
      await flushPromises()

      expect(wrapper.findAll('.wave .curve')).toHaveLength(1)
      expect(wrapper.findAll('.wave .diagonal')).toHaveLength(1)
      expect(wrapper.findAll('.wave i')).toHaveLength(0)
    })

    it('runs from left to right, with a higher output further up', async () => {
      const { wrapper } = await openPage('COMP')
      const points = wrapper
        .find('.wave .curve')
        .attributes('points')!
        .split(' ')
        .map((point) => point.split(',').map(Number) as [number, number])

      const [firstX, firstY] = points[0]!
      const [lastX, lastY] = points[points.length - 1]!
      expect([firstX, lastX]).toEqual([0, 100])
      // In an SVG, y runs down
      expect(lastY).toBeLessThan(firstY)
    })

    it.each([
      { setting: 'threshold', index: THRESHOLD, value: -50, changes: true },
      { setting: 'ratio', index: RATIO, value: 15, changes: true },
      { setting: 'attack', index: ATTACK, value: 0.9, changes: false },
      { setting: 'release', index: RELEASE, value: 0.9, changes: false },
    ])('changes with $setting: $changes', async ({ setting, index, value, changes }) => {
      const { wrapper, knobs, settings } = await openPage('COMP')
      const points = () => wrapper.find('.wave .curve').attributes('points')
      const before = points()
      expect(before).toBeTruthy()

      knobs[index]!.vm.$emit('update:modelValue', value)
      await nextTick()

      expect(settings[setting]).toBe(value)
      expect(points() !== before).toBe(changes)
    })

    it.each(Object.keys(PAGES).filter((page) => page !== 'COMP'))(
      'is not on the %s page, which shows bars',
      async (page) => {
        const { wrapper } = await openPage(page)
        await flushPromises()

        expect(wrapper.findAll('.wave i')).toHaveLength(BAR_COUNT)
        expect(wrapper.find('.wave svg').exists()).toBe(false)
      },
    )
  })

  describe('sweep', () => {
    async function openHit(hit: { pitch: number; decay: number } = { pitch: 0, decay: 2000 }) {
      const display = await openWaveformDisplay()
      // Only now: loading the sample needs real timers
      vi.useFakeTimers()

      const { groovebox } = display
      const trackId = groovebox.selectedTrack.value.id
      const start = () => {
        groovebox.state.value.currentHits[trackId] = { startedAt: performance.now(), ...hit }
      }

      const dimmed = () => display.wrapper.findAll('.wave i').map((bar) => bar.classes('dim'))
      const run = async (milliseconds: number) => {
        vi.advanceTimersByTime(milliseconds)
        await nextTick()
      }

      return { ...display, start, dimmed, run }
    }

    // The fake sample lasts 100 ms

    it('has all bars bright without a hit', async () => {
      const { dimmed } = await openHit()

      expect(dimmed()).toEqual(allBars(false))
    })

    it('dims all bars when a hit starts', async () => {
      const { start, dimmed, run } = await openHit()

      start()
      await run(0)

      expect(dimmed()).toEqual(allBars(true))
    })

    it('brightens the bars from left to right as the hit plays', async () => {
      const { start, dimmed, run } = await openHit()

      start()
      await nextTick()
      await run(50)

      expect(
        dimmed()
          .slice(0, BAR_COUNT * 0.375)
          .every((bar) => !bar),
      ).toBe(true)
      expect(
        dimmed()
          .slice(BAR_COUNT * 0.625)
          .every((bar) => bar),
      ).toBe(true)
    })

    it('has all bars bright when the sample has ended', async () => {
      const { start, dimmed, run } = await openHit()

      start()
      await nextTick()
      await run(150)

      expect(dimmed()).toEqual(allBars(false))
    })

    it('has all bars bright when the decay has ended', async () => {
      const { start, dimmed, run } = await openHit({ pitch: 0, decay: 20 })

      start()
      await nextTick()
      await run(10)
      expect(dimmed().some((bar) => bar)).toBe(true)

      await run(30)
      expect(dimmed()).toEqual(allBars(false))
    })

    it('has all bars bright when the groovebox stops', async () => {
      const { groovebox, start, dimmed, run } = await openHit()

      start()
      await nextTick()
      await run(20)
      expect(dimmed().some((bar) => bar)).toBe(true)

      groovebox.stop()
      await nextTick()

      expect(dimmed()).toEqual(allBars(false))
    })

    it('starts again with a new hit', async () => {
      const { start, dimmed, run } = await openHit()

      start()
      await nextTick()
      await run(150)
      start()
      await nextTick()
      await run(0)

      expect(dimmed()).toEqual(allBars(true))
    })

    it('still sweeps and follows the volume once the sample has been played', async () => {
      const { groovebox, start, bars, dimmed, run } = await openHit()
      groovebox.toggleStep(groovebox.selectedTrack.value.id, 0)
      await groovebox.play()
      expect(FakeAudioContext.current.sources).toHaveLength(1)
      groovebox.stop()

      start()
      await nextTick()
      await run(20)
      expect(dimmed().some((bar) => bar)).toBe(true)

      groovebox.selectedTrack.value.volume = 0.5
      await nextTick()
      expect(bars()[MIDDLE]).toBeCloseTo(25)
    })

    it('finishes the sweep after a visit to the COMP page', async () => {
      const { wrapper, start, dimmed, run } = await openHit()
      const open = (page: string) =>
        wrapper
          .findAll('button')
          .find((button) => button.text() === page)!
          .trigger('click')

      start()
      await nextTick()
      await run(20)
      await open('COMP')
      await run(20)
      await open('Mix')
      await run(20)
      expect(dimmed()).toHaveLength(BAR_COUNT)
      expect(dimmed().some((bar) => bar)).toBe(true)

      await run(100)
      expect(dimmed()).toEqual(allBars(false))
    })
  })
})
