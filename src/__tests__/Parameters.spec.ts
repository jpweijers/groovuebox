import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BAR_COUNT } from '@/audio/waveform.ts'
import { changeTempo } from '@/domain/current-hit.ts'
import {
  FakeAudioContext,
  FakeOfflineAudioContext,
  installFakeStorage,
  installFakeWebAudio,
} from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'
import { tap } from './tap'

// Passes through, but lets tests count the runs
vi.mock('@/audio/waveform.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/audio/waveform.ts')>()
  return {
    ...actual,
    computeWaveform: vi.fn(actual.computeWaveform),
    computeApproximateWaveform: vi.fn(actual.computeApproximateWaveform),
    makeWaveformCopies: vi.fn(actual.makeWaveformCopies),
  }
})

beforeEach(() => {
  vi.resetModules()
  installFakeWebAudio()
  installFakeTickWorker()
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
    ['distortion', 0.14, 0.5],
  ],
  ENV: [
    ['attack', 40, 120],
    ['hold', 250, 600],
    ['decay', 777, 888],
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
    null, // bars, tested below
  ],
  COMP: [
    ['threshold', -33, -20],
    ['ratio', 7, 9],
    ['release', 0.19, 0.6],
    ['makeup', 2.5, 6],
  ],
  MASTER: [
    ['djFilter', 0.2, -0.5],
    ['crackle', 0.3, 0.7],
    ['wobble', 0.4, 0.8],
    ['pump', 0.6, 0.9],
  ],
}

/** The pages of the whole mix instead of one track. */
const GLOBAL_PAGES = ['COMP', 'MASTER']

async function openPage(page: string) {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Parameters } = await import('@/components/Groovebox/Parameters.vue')
  const { default: HardwareEncoder } = await import('@/components/Hardware/HardwareEncoder.vue')

  const { state } = useGroovebox()
  const groups = GLOBAL_PAGES.includes(page)
    ? [state.value.compression, state.value.master]
    : [state.value.tracks[0]!]
  // Both groups as one set, so that it shows when a knob changes a setting of the other group
  const settings: Record<string, unknown> = {}
  for (const group of groups as unknown as Record<string, unknown>[]) {
    for (const name of Object.keys(group)) {
      Object.defineProperty(settings, name, {
        enumerable: true,
        get: () => group[name],
        set: (value) => (group[name] = value),
      })
    }
  }
  for (const knob of PAGES[page]!) if (knob) settings[knob[0]] = knob[1]

  const wrapper = mount(Parameters)
  const button = wrapper.findAll('button').find((candidate) => candidate.text().trim() === page)!
  await tap(button.element)

  const row = wrapper
    .findAll('.encoder-row')
    .find((candidate) => (candidate.element as HTMLElement).style.display !== 'none')!
  const knobs = row.findAllComponents(HardwareEncoder)

  return { wrapper, settings, knobs, snapshot: () => JSON.parse(JSON.stringify(settings)) }
}

/** Turns a knob to `value`, with the start of the gesture that goes before it. */
function turn(knob: VueWrapper, value: number): void {
  knob.vm.$emit('grab')
  knob.vm.$emit('update:modelValue', value)
}

/** The PAN knob, to turn with real pointer events, with a value for T01 (selected) and T05. */
async function openPanKnob(panT01: number, panT05: number) {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { state, selectTrack, resetAllTracks } = useGroovebox()
  const { knobs } = await openPage('Mix')
  state.value.tracks[0]!.pan = panT01
  state.value.tracks[4]!.pan = panT05
  await nextTick()

  const knob = knobs[1]!.get('.knob').element as HTMLElement
  // jsdom has no pointer capture
  knob.setPointerCapture = vi.fn()
  knob.hasPointerCapture = vi.fn(() => false)
  const send = (type: string, clientY = 0) =>
    knob.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientY }))
  const pan = (track: number) => state.value.tracks[track]!.pan

  return { pan, selectTrack, resetAllTracks, send }
}

async function openWaveformDisplay() {
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  const { default: Parameters } = await import('@/components/Groovebox/Parameters.vue')
  const groovebox = useGroovebox()
  const wrapper = mount(Parameters)
  await flushPromises()
  // The waveform was just computed: let that frame end, so the next change computes at once
  await new Promise((resolve) => requestAnimationFrame(resolve))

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
    turn(knobs[index]!, next)

    expect(snapshot()).toEqual({ ...before, [setting]: next })
  })

  it('keeps a held knob on the track where it was grabbed', async () => {
    const { pan, selectTrack, send } = await openPanKnob(0, -0.5)

    // A quarter of the full drag of 125 px is a quarter of the range from -1 to 1
    send('pointerdown', 125)
    selectTrack(4)
    await nextTick()
    send('pointermove', 93.75)
    send('pointerup', 93.75)
    expect([pan(0), pan(4)]).toEqual([0.5, -0.5])
    await nextTick()

    // The next drag starts from the value of the selected track
    send('pointerdown', 125)
    send('pointermove', 93.75)
    send('pointerup', 93.75)
    expect([pan(0), pan(4)]).toEqual([0.5, 0])
  })

  it('keeps a held knob on its track after Clear All', async () => {
    const { pan, selectTrack, resetAllTracks, send } = await openPanKnob(0.3, 0)
    selectTrack(4)
    await nextTick()

    send('pointerdown', 125)
    resetAllTracks()
    await nextTick()
    send('pointermove', 93.75)
    send('pointerup', 93.75)

    // Clear All selects T01 again
    expect([pan(0), pan(4)]).toEqual([0, 0.5])
  })

  it('resets the track where the second tap of a double tap started', async () => {
    const { pan, selectTrack, send } = await openPanKnob(0.3, -0.5)

    send('pointerdown')
    send('pointerup')
    send('pointerdown')
    selectTrack(4)
    await nextTick()
    send('pointerup')

    expect([pan(0), pan(4)]).toEqual([0, -0.5])
  })

  it.each([
    {
      page: 'Sound II',
      setting: 'delayDivision',
      index: 2,
      choices: ['1/4', '1/8', '1/8T', '1/16'],
    },
    { page: 'Timing', setting: 'swingDivision', index: 1, choices: [8, 16] },
    { page: 'Timing', setting: 'bars', index: 3, choices: [1, 2, 4, 8, 16] },
  ])('$page: $setting knob covers every choice', async ({ page, setting, index, choices }) => {
    const { settings, knobs } = await openPage(page)
    const knob = knobs[index]!
    const chosen = []

    for (let value = knob.props('min')!; value <= knob.props('max')!; value++) {
      turn(knob, value)
      chosen.push(settings[setting])
    }

    expect(chosen).toEqual(choices)
  })

  it.each([
    { page: 'Sound I', labels: ['PITCH', 'FILTER', 'DRIVE', ''] },
    { page: 'ENV', labels: ['ATTACK', 'HOLD', 'DECAY', ''] },
  ])('has $labels on the $page page', async ({ page, labels }) => {
    const { wrapper } = await openPage(page)
    const params = wrapper.findAll('.display__params span').map((param) => param.text())

    expect(params.map((param) => param.replace(/[\d.-]+$/, ''))).toEqual(labels)
  })

  it.each([
    { page: 'COMP', params: ['THRESHOLD-33.0dB', 'RATIO7x', 'RELEASE0.19s', 'MAKEUP2.5dB'] },
    { page: 'MASTER', params: ['DJ FILTER0.20', 'CRACKLE0.30', 'WOBBLE0.40', 'PUMP0.60'] },
  ])('shows the settings of the $page page, with units', async ({ page, params }) => {
    const { wrapper } = await openPage(page)

    expect(wrapper.findAll('.display__params span').map((param) => param.text())).toEqual(params)
  })

  it.each([
    { page: 'Mix', index: 0, value: 0.5, shown: 'VOL0.50' },
    { page: 'Mix', index: 1, value: -1, shown: 'PAN-1.00' },
    { page: 'Sound I', index: 0, value: -12, shown: 'PITCH-12' },
    { page: 'Sound II', index: 2, value: 1, shown: 'TIME1/8' },
    { page: 'COMP', index: 3, value: 6, shown: 'MAKEUP6.0dB' },
    { page: 'MASTER', index: 0, value: -1, shown: 'DJ FILTER-1.00' },
  ])(
    'shows as many decimals as the step of the knob: $shown',
    async ({ page, index, value, shown }) => {
      const { wrapper, knobs } = await openPage(page)

      turn(knobs[index]!, value)
      await nextTick()

      expect(wrapper.findAll('.display__params span')[index]!.text()).toBe(shown)
    },
  )

  it.each(GLOBAL_PAGES)(
    'shows the %s page as G Global, with empty knobs after its own',
    async (page) => {
      const { wrapper } = await openPage(page)
      const { default: HardwareEncoder } = await import('@/components/Hardware/HardwareEncoder.vue')
      const row = wrapper
        .findAll('.encoder-row')
        .find((candidate) => (candidate.element as HTMLElement).style.display !== 'none')!

      expect(wrapper.find('.display__top b').text()).toBe('G')
      expect(wrapper.find('.display__top').text()).toContain('Global')
      expect(row.findAllComponents(HardwareEncoder)).toHaveLength(4)
    },
  )

  it.each([
    {
      track: 0,
      sampleUrl: '/samples/boom-bap/BB_KCK_Dusty_01.flac',
      shown: 'BB_KCK_Dusty_01.flac',
    },
    { track: 4, sampleUrl: '', shown: 'Perc' },
  ])(
    'shows the sample file of track $track, or its type without one: $shown',
    async ({ track, sampleUrl, shown }) => {
      const { useGroovebox } = await import('@/composables/useGroovebox.ts')
      const { state, selectTrack } = useGroovebox()
      state.value.tracks[track]!.sampleUrl = sampleUrl
      const { wrapper } = await openPage('Mix')

      selectTrack(track)
      await nextTick()

      expect(wrapper.find('.display__top').text()).toContain(shown)
    },
  )

  it('has 8 page buttons, with ENV after both Sound pages and COMP and MASTER before Timing', async () => {
    const { wrapper } = await openPage('Mix')

    expect(wrapper.findAll('.pages button').map((button) => button.text().trim())).toEqual([
      'Mix',
      'Sound I',
      'Sound II',
      'ENV',
      'CRUSH',
      'COMP',
      'MASTER',
      'Timing',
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
      // The sample was just computed in this frame, so the change waits for the next
      await new Promise((resolve) => requestAnimationFrame(resolve))
      await nextTick()
      expect(bars()[MIDDLE]).toBeCloseTo(50)
    })

    it('is empty for a track without a sample', async () => {
      const { groovebox, bars } = await openDisplay()

      groovebox.state.value.tracks[6]!.sampleUrl = ''
      groovebox.selectTrack(6)
      await flushPromises()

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
    it.each(GLOBAL_PAGES)(
      'replaces the bars on the %s page, with a diagonal for no compression',
      async (page) => {
        const { wrapper } = await openPage(page)
        await flushPromises()

        expect(wrapper.findAll('.wave .curve')).toHaveLength(1)
        expect(wrapper.findAll('.wave .diagonal')).toHaveLength(1)
        expect(wrapper.findAll('.wave i')).toHaveLength(0)
      },
    )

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
      { page: 'COMP', setting: 'threshold', index: 0, value: -50, changes: true },
      { page: 'COMP', setting: 'ratio', index: 1, value: 15, changes: true },
      { page: 'COMP', setting: 'release', index: 2, value: 0.9, changes: false },
      { page: 'COMP', setting: 'makeup', index: 3, value: 6, changes: true },
      { page: 'MASTER', setting: 'djFilter', index: 0, value: -0.9, changes: false },
      { page: 'MASTER', setting: 'crackle', index: 1, value: 0.9, changes: false },
      { page: 'MASTER', setting: 'wobble', index: 2, value: 0.9, changes: false },
      { page: 'MASTER', setting: 'pump', index: 3, value: 0.9, changes: false },
    ])('changes with $setting: $changes', async ({ page, setting, index, value, changes }) => {
      const { wrapper, knobs, settings } = await openPage(page)
      const points = () => wrapper.find('.wave .curve').attributes('points')
      const before = points()
      expect(before).toBeTruthy()

      turn(knobs[index]!, value)
      await nextTick()

      expect(settings[setting]).toBe(value)
      expect(points() !== before).toBe(changes)
    })

    it('rises with the make-up gain', async () => {
      const { wrapper, settings } = await openPage('COMP')
      const { useGroovebox } = await import('@/composables/useGroovebox.ts')
      /** The y of every point, from 0 at the top to 100 at the bottom. */
      const heights = () =>
        wrapper
          .find('.wave .curve')
          .attributes('points')!
          .split(' ')
          .map((point) => Number(point.split(',')[1]))
      const before = heights()

      useGroovebox().setCompressionParameter('makeup', Number(settings.makeup) + 6)
      await nextTick()

      // 6 of the 60 dB, at every point that was not already at the top
      heights().forEach((y, index) => {
        expect(y).toBeCloseTo(Math.max(0, before[index]! - 10), 6)
      })
    })

    it.each(Object.keys(PAGES).filter((page) => !GLOBAL_PAGES.includes(page)))(
      'is not on the %s page, which shows bars',
      async (page) => {
        const { wrapper } = await openPage(page)
        await flushPromises()

        expect(wrapper.findAll('.wave i')).toHaveLength(BAR_COUNT)
        expect(wrapper.find('.wave svg').exists()).toBe(false)
      },
    )
  })

  describe('mix wave', () => {
    async function openMix() {
      const { wrapper, knobs } = await openPage('COMP')
      const { useGroovebox } = await import('@/composables/useGroovebox.ts')
      const groovebox = useGroovebox()
      await flushPromises()
      // The page asked for its first frame with real timers: let it pass before faking them.
      // Frames are limited to 30 a second and the first one only sets the time to count from, so
      // it takes a few: the one that measures nothing is the one that pauses the frames.
      await new Promise((resolve) => setTimeout(resolve, 100))
      vi.useFakeTimers()

      /** The y of every point of a shape, from 0 at the top to 100 at the bottom. */
      const heights = (shape: string) =>
        wrapper
          .find(`.wave ${shape}`)
          .attributes('points')!
          .split(' ')
          .map((point) => Number(point.split(',')[1]))

      /** Plays the mix at a steady level before and after the compressor. */
      const play = async (before: number, after: number) => {
        await groovebox.play()
        const context = FakeAudioContext.current
        // The mix is measured after the make-up gain, which sits right behind the compressor
        const makeup = context.gains.find((gain) => context.compressor.outputs.includes(gain))!
        for (const analyser of context.analysers) {
          analyser.level = makeup.outputs.includes(analyser) ? after : before
        }
        context.currentTime += 0.5
        // After a resume the first frame only sets the time to count from: with the limit of
        // 30 frames a second, a measuring frame follows after about 50 ms
        vi.advanceTimersByTime(100)
        await nextTick()
      }

      return { wrapper, knobs, heights, play }
    }

    it('is on the MASTER page too', async () => {
      const { wrapper } = await openPage('MASTER')
      await flushPromises()

      for (const shape of ['before', 'after', 'reduction']) {
        expect(wrapper.findAll(`.wave .${shape}`)).toHaveLength(1)
      }
    })

    it('shows before, after and the reduction next to the curve', async () => {
      const { wrapper } = await openMix()

      for (const shape of ['curve', 'before', 'after', 'reduction']) {
        expect(wrapper.findAll(`.wave .${shape}`)).toHaveLength(1)
      }
      expect(wrapper.findAll('.wave i')).toHaveLength(0)
    })

    it('is empty with a flat line at the top before the first play', async () => {
      const { heights } = await openMix()

      expect(new Set(heights('.before'))).toEqual(new Set([50]))
      expect(new Set(heights('.after'))).toEqual(new Set([50]))
      expect(new Set(heights('.reduction'))).toEqual(new Set([0]))
    })

    it('shows the levels around the middle and the reduction from the top', async () => {
      const { knobs, heights, play } = await openMix()
      // Without make-up gain, all of the difference between before and after is reduction
      turn(knobs[3]!, 0)
      await play(0.8, 0.4)

      expect(Math.min(...heights('.before'))).toBeCloseTo(10)
      expect(Math.max(...heights('.before'))).toBeCloseTo(90)
      expect(Math.min(...heights('.after'))).toBeCloseTo(30)
      expect(Math.max(...heights('.after'))).toBeCloseTo(70)
      // 6.02 of the 24 dB
      expect(Math.max(...heights('.reduction'))).toBeCloseTo(25.1, 1)
    })

    it('comes in from the right', async () => {
      const { heights, play } = await openMix()
      await play(0.8, 0.4)

      const reduction = heights('.reduction')
      expect(reduction[0]).toBe(0)
      expect(reduction[reduction.length - 1]).toBeGreaterThan(0)
    })

    it('cuts off levels above full scale and reduction below -24 dB', async () => {
      const { heights, play } = await openMix()
      await play(2, 0.01)

      expect(Math.min(...heights('.before'))).toBe(0)
      expect(Math.max(...heights('.before'))).toBe(100)
      expect(Math.max(...heights('.reduction'))).toBe(100)
    })

    it('draws the halo along the same points as the reduction line', async () => {
      const { wrapper, play } = await openMix()
      await play(0.8, 0.4)

      const points = (shape: string) => wrapper.find(`.wave ${shape}`).attributes('points')
      expect(points('.halo')).toBeTruthy()
      expect(points('.halo')).toBe(points('.reduction'))
    })
  })

  describe('values of held knobs', () => {
    /** The page Sound I, and which of its 4 values are large. */
    async function openSoundPage(props: { compact?: boolean }) {
      const { wrapper, knobs } = await openPage('Sound I')
      await wrapper.setProps(props)
      const large = () =>
        wrapper
          .findAll('.display__params b')
          .flatMap((value, index) => (value.classes('large') ? [index] : []))
      return { wrapper, knobs, large }
    }

    it('are large when compact, each until its own finger lifts', async () => {
      const { knobs, large } = await openSoundPage({ compact: true })
      expect(large()).toEqual([])

      knobs[0]!.vm.$emit('grab')
      knobs[2]!.vm.$emit('grab')
      await nextTick()
      expect(large()).toEqual([0, 2])

      knobs[0]!.vm.$emit('release')
      await nextTick()
      expect(large()).toEqual([2])

      knobs[2]!.vm.$emit('release')
      await nextTick()
      expect(large()).toEqual([])
    })

    it('are not large on another page than that of the held knob', async () => {
      const { wrapper, knobs, large } = await openSoundPage({ compact: true })

      knobs[0]!.vm.$emit('grab')
      const mix = wrapper.findAll('button').find((button) => button.text() === 'Mix')!
      await tap(mix.element)

      expect(large()).toEqual([])
    })

    it('stay the same size when not compact', async () => {
      const { knobs, large } = await openSoundPage({})

      knobs[0]!.vm.$emit('grab')
      await nextTick()

      expect(large()).toEqual([])
    })
  })

  describe('while not visible', () => {
    it('computes no waveform, and has the bars back once visible', async () => {
      const { computeWaveform } = await import('@/audio/waveform.ts')
      const { wrapper, groovebox, bars } = await openWaveformDisplay()
      expect(bars()).toHaveLength(BAR_COUNT)

      await wrapper.setProps({ visible: false })
      vi.mocked(computeWaveform).mockClear()
      groovebox.state.value.tracks[0]!.volume = 0.3
      groovebox.selectTrack(1)
      await flushPromises()
      await new Promise((resolve) => requestAnimationFrame(resolve))
      expect(computeWaveform).not.toHaveBeenCalled()
      expect(bars()).toEqual([])

      await wrapper.setProps({ visible: true })
      await flushPromises()
      expect(bars()).toHaveLength(BAR_COUNT)
    })

    it('does not measure the mix, and does so again once visible', async () => {
      const { wrapper } = await openPage('COMP')
      const { audioEngine } = await import('@/audio/AudioEngine.ts')
      const { useGroovebox } = await import('@/composables/useGroovebox.ts')
      await useGroovebox().play()
      const readMix = vi.spyOn(audioEngine, 'readMix')
      const wait = () => new Promise((resolve) => setTimeout(resolve, 100))

      await wrapper.setProps({ visible: false })
      readMix.mockClear()
      await wait()
      expect(readMix).not.toHaveBeenCalled()

      await wrapper.setProps({ visible: true })
      await wait()
      expect(readMix).toHaveBeenCalled()
    })
  })

  describe('recomputing', () => {
    it('does not recompute while steps advance', async () => {
      const { groovebox } = await openWaveformDisplay()
      const { computeWaveform } = await import('@/audio/waveform.ts')
      vi.useFakeTimers()
      vi.mocked(computeWaveform).mockClear()

      await groovebox.play()
      const steps = new Set<number>()
      for (let index = 0; index < 40; index++) {
        FakeAudioContext.current.currentTime += 0.1
        vi.advanceTimersByTime(100)
        await nextTick()
        steps.add(groovebox.state.value.currentStep)
      }

      expect(steps.size).toBeGreaterThan(3)
      expect(computeWaveform).not.toHaveBeenCalled()
    })

    /** Fakes only the animation frames: loading the sample needs real timers. */
    async function openWithFrames() {
      const display = await openWaveformDisplay()
      const { computeWaveform } = await import('@/audio/waveform.ts')
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
      vi.mocked(computeWaveform).mockClear()

      const nextFrame = async () => {
        vi.advanceTimersToNextFrame()
        await nextTick()
      }
      return { ...display, computeWaveform: vi.mocked(computeWaveform), nextFrame }
    }

    it('recomputes once at once and once after the frame for changes within one frame', async () => {
      const { groovebox, bars, computeWaveform, nextFrame } = await openWithFrames()
      const track = groovebox.state.value.tracks[0]!

      for (const volume of [0.9, 0.8, 0.7, 0.6, 0.5]) {
        track.volume = volume
        await nextTick()
      }
      expect(computeWaveform).toHaveBeenCalledTimes(1)

      await nextFrame()
      expect(computeWaveform).toHaveBeenCalledTimes(2)
      expect(bars()[MIDDLE]).toBeCloseTo(25)

      await nextFrame()
      expect(computeWaveform).toHaveBeenCalledTimes(2)
    })

    it('recomputes when ATTACK or HOLD turns', async () => {
      const { groovebox, bars, nextFrame } = await openWithFrames()
      const track = groovebox.state.value.tracks[0]!
      const turn = async (changes: Partial<typeof track>) => {
        Object.assign(track, changes)
        await nextTick()
        await nextFrame()
      }

      // The middle of the 100 ms sample is a quarter of the way up a 200 ms attack
      await turn({ attack: 200 })
      expect(bars()[MIDDLE]).toBeCloseTo(12.5, 0)

      await turn({ attack: 2, decay: 10 })
      expect(bars()[MIDDLE]).toBeCloseTo(0)

      await turn({ hold: 2_000 })
      expect(bars()[MIDDLE]).toBeCloseTo(50)
    })

    it('recomputes at once for a new sample, also within a frame', async () => {
      const { groovebox, bars, computeWaveform } = await openWithFrames()
      groovebox.state.value.tracks[0]!.volume = 0.9
      groovebox.state.value.tracks[1]!.volume = 0.5
      await nextTick()
      expect(computeWaveform).toHaveBeenCalledTimes(1)

      groovebox.selectTrack(1)
      await flushPromises()

      expect(computeWaveform).toHaveBeenCalledTimes(2)
      expect(bars()[MIDDLE]).toBeCloseTo(25)
    })
  })

  describe('quick runs and limits', () => {
    /** Makes every sample a steady 0.5, for `seconds` seconds. */
    function decodeSteady(seconds: number) {
      const channel = new Float32Array(seconds * 6400).fill(0.5)
      vi.stubGlobal(
        'OfflineAudioContext',
        class extends FakeOfflineAudioContext {
          override async decodeAudioData() {
            return {
              numberOfChannels: 1,
              length: channel.length,
              sampleRate: 6400,
              getChannelData: () => channel,
              acquire: () => {},
            }
          }
        },
      )
    }

    it.each([
      { run: 'computeWaveform', seconds: 0.1 },
      { run: 'computeApproximateWaveform', seconds: 2 },
    ] as const)('limits the bars of $run to full height', async ({ run, seconds }) => {
      decodeSteady(seconds)
      const { groovebox, bars } = await openWaveformDisplay()
      const waveform = await import('@/audio/waveform.ts')
      // As DRIVE and the filter can, above full height
      vi.mocked(waveform[run]).mockReturnValueOnce(Array.from({ length: BAR_COUNT }, () => 1.5))

      groovebox.state.value.tracks[0]!.volume = 0.9
      await nextTick()

      expect(bars()[MIDDLE]).toBe(100)
    })

    describe('a sample longer than 1 second', () => {
      /** Opens the display, then fakes the frames and timers: loading needs real ones. */
      async function openFaked(seconds = 2) {
        decodeSteady(seconds)
        const display = await openWaveformDisplay()
        const waveform = await import('@/audio/waveform.ts')
        vi.useFakeTimers({
          toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'],
        })
        const exact = vi.mocked(waveform.computeWaveform)
        const approximate = vi.mocked(waveform.computeApproximateWaveform)
        const copies = vi.mocked(waveform.makeWaveformCopies)
        exact.mockClear()
        approximate.mockClear()

        const wait = async (milliseconds: number) => {
          vi.advanceTimersByTime(milliseconds)
          await nextTick()
        }
        return { ...display, exact, approximate, copies, wait }
      }

      it('computes exactly only 200 ms after the last change of a burst', async () => {
        const { groovebox, bars, exact, approximate, copies, wait } = await openFaked()
        const track = groovebox.state.value.tracks[0]!
        copies.mockClear()

        for (const volume of [0.9, 0.8, 0.7, 0.6, 0.5]) {
          track.volume = volume
          await nextTick()
          await wait(150)
        }
        expect(approximate).toHaveBeenCalledTimes(5)
        expect(bars()[MIDDLE]).toBeCloseTo(25)

        await wait(49)
        expect(exact).not.toHaveBeenCalled()

        await wait(1)
        expect(exact).toHaveBeenCalledTimes(1)
        expect(exact.mock.lastCall![1].volume).toBe(0.5)
        expect(bars()[MIDDLE]).toBeCloseTo(25)

        await wait(1000)
        expect(exact).toHaveBeenCalledTimes(1)
        expect(copies).not.toHaveBeenCalled()
      })

      it('computes a new sample exactly at once, and drops the waiting runs', async () => {
        const { groovebox, bars, exact, approximate, wait } = await openFaked()
        groovebox.state.value.tracks[1]!.volume = 0.5
        for (const volume of [0.9, 0.8]) {
          groovebox.state.value.tracks[0]!.volume = volume
          await nextTick()
        }
        expect(approximate).toHaveBeenCalledTimes(1)

        groovebox.selectTrack(1)
        await flushPromises()
        expect(exact).toHaveBeenCalledTimes(1)
        expect(bars()[MIDDLE]).toBeCloseTo(25)

        await wait(1000)
        expect(exact).toHaveBeenCalledTimes(1)
        expect(approximate).toHaveBeenCalledTimes(1)
      })

      it('leaves a short sample to the exact run, with none after 200 ms', async () => {
        const { groovebox, exact, approximate, wait } = await openFaked(1)

        groovebox.state.value.tracks[0]!.volume = 0.9
        await nextTick()
        expect(exact).toHaveBeenCalledTimes(1)

        await wait(1000)
        expect(exact).toHaveBeenCalledTimes(1)
        expect(approximate).not.toHaveBeenCalled()
      })
    })
  })

  describe('sweep', () => {
    async function openHit(shape: { attack?: number; hold?: number; decay?: number } = {}) {
      const envelope = { pitch: 0, attack: 2, hold: 0, decay: 2000, ...shape }
      const display = await openWaveformDisplay()
      // Only now: loading the sample needs real timers
      vi.useFakeTimers()

      const { groovebox } = display
      const trackId = groovebox.selectedTrack.value.id
      /** Starts a hit that follows the tempo, at `speed` times its preset's. */
      const start = (speed = 1) => {
        const now = performance.now()
        groovebox.state.value.currentHits[trackId] = {
          ...envelope,
          startedAt: now,
          presetTempo: 100,
          speed,
          speedSince: now,
          playedBefore: 0,
        }
      }
      const turnTo = (tempo: number) =>
        changeTempo(groovebox.state.value.currentHits[trackId]!, tempo, performance.now())
      /** How many bars the hit has gone by. */
      const played = () => dimmed().filter((bar) => !bar).length

      const dimmed = () => display.wrapper.findAll('.wave i').map((bar) => bar.classes('dim'))
      const run = async (milliseconds: number) => {
        vi.advanceTimersByTime(milliseconds)
        await nextTick()
      }

      return { ...display, start, turnTo, played, dimmed, run }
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
      const { start, dimmed, run } = await openHit({ decay: 20 })

      start()
      await nextTick()
      await run(10)
      expect(dimmed().some((bar) => bar)).toBe(true)

      await run(30)
      expect(dimmed()).toEqual(allBars(false))
    })

    it('keeps the hit going through its attack and hold', async () => {
      const { start, dimmed, run } = await openHit({ attack: 20, hold: 30, decay: 20 })

      start()
      await nextTick()
      await run(55)
      expect(dimmed().some((bar) => bar)).toBe(true)

      await run(25)
      expect(dimmed()).toEqual(allBars(false))
    })

    describe('when the hit follows the tempo', () => {
      /** Starts a hit, and lets `milliseconds` pass. */
      async function openAfter(milliseconds: number, speed?: number) {
        const display = await openHit()
        display.start(speed)
        await nextTick()
        await display.run(milliseconds)
        return display
      }

      it('moves the playhead twice as fast at double the tempo', async () => {
        const { played } = await openAfter(32, 2)

        expect(played()).toBe(Math.floor(BAR_COUNT * 0.64))
      })

      it('continues from where it was when the tempo changes halfway', async () => {
        const { turnTo, played, run } = await openAfter(48)
        const before = played()
        expect(before).toBe(Math.floor(BAR_COUNT * 0.48))

        turnTo(50)
        await run(0)
        expect(played()).toBe(before)

        await run(32)
        expect(played()).toBe(Math.floor(BAR_COUNT * 0.64))
      })

      it('stays lit until its slowed sample ends', async () => {
        const { dimmed, run } = await openAfter(160, 0.5)
        expect(dimmed().some((bar) => bar)).toBe(true)

        await run(64)
        expect(dimmed()).toEqual(allBars(false))
      })

      it('stays lit only until its envelope ends, which the tempo leaves alone', async () => {
        const { start, dimmed, run } = await openHit({ decay: 40 })

        start(0.5)
        await nextTick()
        await run(32)
        expect(dimmed().some((bar) => bar)).toBe(true)

        await run(16)
        expect(dimmed()).toEqual(allBars(false))
      })

      it('shows the right place after selecting another track and back', async () => {
        const { groovebox, turnTo, played, run } = await openAfter(32)

        groovebox.selectTrack(1)
        await flushPromises()
        turnTo(200)
        await run(16)
        groovebox.selectTrack(0)
        // Its sample is there already, but is read asynchronously
        await run(0)
        await run(16)

        expect(played()).toBe(Math.floor(BAR_COUNT * 0.96))
      })

      it("doesn't compute the bars again for a new tempo", async () => {
        const { groovebox, run } = await openAfter(16)
        const waveform = await import('@/audio/waveform.ts')
        const exact = vi.mocked(waveform.computeWaveform)
        exact.mockClear()

        groovebox.setBpm(200)
        await run(32)

        expect(exact).not.toHaveBeenCalled()
      })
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
        tap(wrapper.findAll('button').find((button) => button.text() === page)!.element)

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
