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
})
