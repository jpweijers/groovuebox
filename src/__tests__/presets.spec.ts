import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import { PRESETS, applyPreset, parseSteps } from '@/domain/presets.ts'
import { toCompression, toMaster, toTrackParameters } from '@/domain/sound-parameters.ts'
import { TRACK_TYPES } from '@/domain/track-types.ts'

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
  it('starts with Boom Bap at 77 BPM', () => {
    expect(PRESETS[0]?.name).toBe('Boom Bap')
    expect(PRESETS[0]?.tempo).toBe(77)
  })

  it('has Boom Bap, House, Techno, Drill, Jazz, Blues, Neo Soul, Afro House, Drum & Bass, UK Garage, Dubstep, Moombahton, Soul, Trip Hop and Christmas, in that order, with their tempos', () => {
    expect(PRESETS.map(({ name, tempo }) => [name, tempo])).toEqual([
      ['Boom Bap', 77],
      ['House', 115],
      ['Techno', 130],
      ['Drill', 143],
      ['Jazz', 83],
      ['Blues', 96],
      ['Neo Soul', 80],
      ['Afro House', 122],
      ['Drum & Bass', 174],
      ['UK Garage', 135],
      ['Dubstep', 140],
      ['Moombahton', 100],
      ['Soul', 85],
      ['Trip Hop', 85],
      ['Christmas', 77],
    ])
  })

  it('gives every type a pattern and a sample file in every preset after Boom Bap', () => {
    for (const preset of PRESETS.slice(1)) {
      for (const { type } of TRACK_TYPES) {
        const track = preset.tracks[type]
        expect(track?.steps, `${preset.name} ${type}`).toBeDefined()
        expect(track?.sample, `${preset.name} ${type}`).toMatch(/^[A-Za-z0-9_]{1,17}\.flac$/)
      }
    }
  })

  it('has unique names, folders and sample files', () => {
    const files = PRESETS.flatMap((preset) =>
      Object.values(preset.tracks).flatMap((track) => (track.sample ? [track.sample] : [])),
    )

    expect(new Set(PRESETS.map((preset) => preset.name)).size).toBe(PRESETS.length)
    expect(new Set(PRESETS.map((preset) => preset.folder)).size).toBe(PRESETS.length)
    expect(new Set(files).size).toBe(files.length)
    expect(PRESETS.slice(1).map((preset) => preset.folder)).toEqual([
      'house',
      'techno',
      'drill',
      'jazz',
      'blues',
      'neo-soul',
      'afro-house',
      'drum-and-bass',
      'uk-garage',
      'dubstep',
      'indian',
      'soulful',
      'triphop',
      'christmas',
    ])
  })

  it('only names track types that exist in a new groovebox', () => {
    const types = createGroovebox().tracks.map((track) => track.type)

    for (const preset of PRESETS) {
      for (const type of Object.keys(preset.tracks)) {
        expect(types).toContain(type)
      }
    }
  })

  it('has every Boom Bap sample file in public/', () => {
    const boomBap = PRESETS[0]!

    for (const track of Object.values(boomBap.tracks)) {
      if (!track.sample) continue
      const file = `public/samples/${boomBap.folder}/${track.sample}`
      expect(existsSync(file), file).toBe(true)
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
    state.preset = 'Wrecked'
    state.compression = toCompression({ threshold: -50, ratio: 20, makeup: 12 })
    for (const track of state.tracks) {
      track.steps = track.steps.map(() => ({ active: true, velocity: 0.2 }))
      track.muted = true
      track.sampleUrl = '/samples/wrecked.flac'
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

    expect(result.tempo).toBe(77)
    expect(result.preset).toBe('Boom Bap')
    expect(result.tracks.map((track) => track.sampleUrl)).toEqual([
      '/samples/boom-bap/BB_KCK_Dust.flac',
      '/samples/boom-bap/BB_SNR_Crack.flac',
      '/samples/boom-bap/BB_HAT_Tick.flac',
      '/samples/boom-bap/BB_OHH_Fizz.flac',
      '/samples/boom-bap/BB_SHK_Crunch.flac',
      '/samples/boom-bap/BB_BAS_Floor_F.flac',
      '/samples/boom-bap/BB_KEY_Velvet_Bm.flac',
      '/samples/boom-bap/BB_LP_Drift_Bm.flac',
    ])
    expect(result.compression).toEqual(toCompression())
    result.tracks.forEach((track, index) => {
      const preset = boomBap.tracks[track.type]
      expect(track.steps).toEqual(parseSteps(preset!.steps))
      expect(track.muted).toBe(false)
      expect(track).toMatchObject({
        ...toTrackParameters(preset!.sound),
        swing: 58,
        swingDivision: 16,
        type: fresh.tracks[index]!.type,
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
    const preset = {
      name: 'Tiny',
      folder: 'tiny',
      tempo: 100,
      tracks: { kick: { steps: 'x---------------', sample: 'KCK.flac' } },
    }

    const result = applyPreset(wreck(), preset)

    const bass = result.tracks.find((track) => track.type === 'bass')!
    expect(bass.steps.every((step) => !step.active)).toBe(true)
    expect(bass).toMatchObject(toTrackParameters())
    expect(bass.sampleUrl).toBe('')
    expect(result.tracks[0]!.sampleUrl).toBe('/samples/tiny/KCK.flac')
    expect(result.tracks[0]!.steps[0]).toEqual({ active: true, velocity: 1 })
  })

  it('does not change the state it is given', () => {
    const wrecked = wreck()
    const copy = structuredClone(wrecked)

    applyPreset(wrecked, PRESETS[0]!)

    expect(wrecked).toEqual(copy)
  })
})

describe('the master effects of a preset', () => {
  const presetNamed = (name: string) => PRESETS.find((preset) => preset.name === name)!

  it('are set by the preset', () => {
    const result = applyPreset(createGroovebox(), {
      ...presetNamed('House'),
      master: { djFilter: -0.5 },
    })

    expect(result.master).toEqual(toMaster({ djFilter: -0.5 }))
  })

  it('go to their defaults with a preset that leaves them out', () => {
    const state = { ...createGroovebox(), master: toMaster({ djFilter: 0.8, crackle: 0.4 }) }

    expect(applyPreset(state, presetNamed('Jazz')).master).toEqual(toMaster())
  })

  it.each(['Boom Bap', 'Trip Hop'])('turn the crackle on with %s, and off with House', (name) => {
    const crackling = applyPreset(createGroovebox(), presetNamed(name))
    expect(crackling.master.crackle).toBeGreaterThan(0)
    expect(crackling.master.crackle).toBeLessThanOrEqual(0.5)

    expect(applyPreset(crackling, presetNamed('House')).master.crackle).toBe(0)
  })

  it.each(['House', 'Techno', 'Afro House'])(
    'turn the pump on with %s, and off with Jazz',
    (name) => {
      const pumping = applyPreset(createGroovebox(), presetNamed(name))
      expect(pumping.master.pump).toBeGreaterThan(0)

      expect(applyPreset(pumping, presetNamed('Jazz')).master.pump).toBe(0)
    },
  )

  it('pump more lightly with Afro House than with House and Techno', () => {
    const pump = (name: string) => applyPreset(createGroovebox(), presetNamed(name)).master.pump

    expect(pump('Afro House')).toBeLessThan(pump('House'))
    expect(pump('Afro House')).toBeLessThan(pump('Techno'))
  })
})
