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
const PAGES: Record<string, [string, number, number][]> = {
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
    ['swingDivision', 16, 8],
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
  for (const [setting, saved] of PAGES[page] ?? []) settings[setting] = saved

  const wrapper = mount(Parameters)
  const button = wrapper.findAll('button').find((candidate) => candidate.text().trim() === page)!
  await button.trigger('click')

  const row = wrapper
    .findAll('.encoder-row')
    .find((candidate) => (candidate.element as HTMLElement).style.display !== 'none')!
  const knobs = row.findAllComponents(HardwareEncoder)

  return { settings, knobs, snapshot: () => JSON.parse(JSON.stringify(settings)) }
}

describe('Parameters', () => {
  const cases = Object.entries(PAGES).flatMap(([page, knobs]) =>
    knobs.map(([setting, saved, next], index) => ({ page, setting, saved, next, index })),
  )

  it.each(cases)('$page: $setting knob reads and changes only $setting', async (knobCase) => {
    const { page, setting, saved, next, index } = knobCase
    const { knobs, snapshot } = await openPage(page)
    const before = snapshot()

    expect(knobs[index]!.props('modelValue')).toBe(saved)
    knobs[index]!.vm.$emit('update:modelValue', next)

    expect(snapshot()).toEqual({ ...before, [setting]: next })
  })

  it('Sound II: delay time knob covers every time division', async () => {
    const { settings, knobs } = await openPage('Sound II')
    const knob = knobs[2]!
    const divisions = []

    for (let value = knob.props('min')!; value <= knob.props('max')!; value++) {
      knob.vm.$emit('update:modelValue', value)
      divisions.push(settings.delayDivision)
    }

    expect(divisions).toEqual(['1/4', '1/8', '1/8T', '1/16'])
  })
})
