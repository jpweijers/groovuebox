import { describe, expect, it } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import { PRESETS, applyPreset, parseSteps } from '@/domain/presets.ts'
import { toCompression, toTrackParameters } from '@/domain/sound-parameters.ts'

describe('parseSteps', () => {
  it('turns x, o and - into 16 steps', () => {
    const steps = parseSteps('x-o-------------')

    expect(steps).toHaveLength(16)
    expect(steps[0]).toEqual({ active: true, velocity: 1 })
    expect(steps[1]?.active).toBe(false)
    expect(steps[2]).toEqual({ active: true, velocity: 0.6 })
    expect(steps.slice(3).every((step) => !step.active)).toBe(true)
  })

  it('rejects text that is not 16 long', () => {
    expect(() => parseSteps('x---')).toThrow()
    expect(() => parseSteps('x'.repeat(17))).toThrow()
  })

  it('rejects other characters', () => {
    expect(() => parseSteps('x-------------?-')).toThrow()
  })
})

describe('PRESETS', () => {
  it('starts with Boom Bap at 90 BPM', () => {
    expect(PRESETS[0]?.name).toBe('Boom Bap')
    expect(PRESETS[0]?.tempo).toBe(90)
  })

  it('only names tracks that exist in a new groovebox', () => {
    const names = createGroovebox().tracks.map((track) => track.name)

    for (const preset of PRESETS) {
      for (const name of Object.keys(preset.tracks)) {
        expect(names).toContain(name)
      }
    }
  })

  it('has valid steps for every track', () => {
    for (const preset of PRESETS) {
      for (const track of Object.values(preset.tracks)) {
        expect(parseSteps(track.steps)).toHaveLength(16)
      }
    }
  })
})

describe('applyPreset', () => {
  function wreck() {
    const state = createGroovebox()
    state.tempo = 200
    state.selectedTrack = 3
    state.compression = toCompression({ threshold: -50, ratio: 20, makeup: 12 })
    for (const track of state.tracks) {
      track.steps = track.steps.map(() => ({ active: true, velocity: 0.2 }))
      track.muted = true
      Object.assign(
        track,
        toTrackParameters({ volume: 0.1, filter: 100, distortion: 1, swing: 70 }),
      )
    }
    return state
  }

  it('turns a wrecked groove into exactly Boom Bap', () => {
    const wrecked = wreck()
    const boomBap = PRESETS[0]!
    const fresh = createGroovebox()

    const result = applyPreset(wrecked, boomBap)

    expect(result.tempo).toBe(90)
    expect(result.compression).toEqual(toCompression())
    result.tracks.forEach((track, index) => {
      const preset = boomBap.tracks[track.name]
      expect(track.steps).toEqual(parseSteps(preset!.steps))
      expect(track.muted).toBe(false)
      expect(track).toMatchObject({
        ...toTrackParameters(),
        swing: 58,
        swingDivision: 16,
        name: fresh.tracks[index]!.name,
        sampleUrl: fresh.tracks[index]!.sampleUrl,
        chokeGroup: fresh.tracks[index]!.chokeGroup,
      })
    })
  })

  it('keeps track ids and the selected track', () => {
    const wrecked = wreck()

    const result = applyPreset(wrecked, PRESETS[0]!)

    expect(result.tracks.map((track) => track.id)).toEqual(wrecked.tracks.map((track) => track.id))
    expect(result.selectedTrack).toBe(3)
  })

  it('gives tracks the preset does not name empty steps and default sounds', () => {
    const preset = { name: 'Tiny', tempo: 100, tracks: { Kick: { steps: 'x---------------' } } }

    const result = applyPreset(wreck(), preset)

    const bass = result.tracks.find((track) => track.name === 'Bass')!
    expect(bass.steps.every((step) => !step.active)).toBe(true)
    expect(bass).toMatchObject(toTrackParameters())
    expect(result.tracks[0]!.steps[0]).toEqual({ active: true, velocity: 1 })
  })

  it('does not change the state it is given', () => {
    const wrecked = wreck()
    const copy = structuredClone(wrecked)

    applyPreset(wrecked, PRESETS[0]!)

    expect(wrecked).toEqual(copy)
  })
})
