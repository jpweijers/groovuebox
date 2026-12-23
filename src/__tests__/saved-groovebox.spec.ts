import { describe, expect, it } from 'vitest'
import { createGroovebox } from '@/domain/create.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import { parseGroovebox } from '@/domain/saved-groovebox.ts'
import { toMaster } from '@/domain/sound-parameters.ts'

/** A save that a test may damage in ways the types don't allow. */
interface Damaged {
  tempo: unknown
  selectedTrack: unknown
  compression: unknown
  master: unknown
  tracks: any[]
}

/** A groovebox that differs from a new one, so that starting afresh shows. */
function recognizable(): PersistedState {
  return { ...createGroovebox(), tempo: 133 }
}

/** The state without the track ids, which are random. */
function withoutIds({ tracks, ...state }: PersistedState) {
  return { ...state, tracks: tracks.map(({ id: _id, ...track }) => track) }
}

describe('parseGroovebox', () => {
  it('gives back a valid save as it is', () => {
    const saved = recognizable()

    expect(parseGroovebox(JSON.stringify(saved))).toEqual(saved)
  })

  it('loads a save without ATTACK and HOLD with their defaults', () => {
    const saved = recognizable()
    const old = {
      ...saved,
      tracks: saved.tracks.map(({ attack: _a, hold: _h, ...track }) => track),
    }

    expect(parseGroovebox(JSON.stringify(old))).toEqual(saved)
  })

  it("gives every track its preset's current sample, whatever the save names", () => {
    const saved = recognizable()
    const old = {
      ...saved,
      tracks: saved.tracks.map((t) => ({ ...t, sampleUrl: '/samples/old.wav' })),
    }

    expect(parseGroovebox(JSON.stringify(old))).toEqual(saved)
  })

  it('keeps the samples of a preset that no longer exists', () => {
    const saved = { ...recognizable(), preset: 'Dancehall' }
    saved.tracks[0]!.sampleUrl = '/samples/dancehall/kick.wav'

    expect(parseGroovebox(JSON.stringify(saved))).toEqual(saved)
  })

  it('keeps the groove of a save without master effects, which get their defaults', () => {
    const saved = recognizable()
    const { master: _master, ...old } = saved

    expect(parseGroovebox(JSON.stringify(old))).toEqual({ ...saved, master: toMaster() })
  })

  it('keeps the groove of a save without a pump, which gets 0', () => {
    const saved = recognizable()
    const { pump: _pump, ...master } = { ...saved.master, crackle: 0.4 }

    expect(parseGroovebox(JSON.stringify({ ...saved, master }))).toEqual({
      ...saved,
      master: { ...master, pump: 0 },
    })
  })

  it("keeps the compressor's attack, which has no knob", () => {
    const saved = recognizable()
    saved.compression.attack = 0.18

    expect(parseGroovebox(JSON.stringify(saved)).compression.attack).toBe(0.18)
  })

  it('brings saved master effects back within their limits', () => {
    const saved = { ...recognizable(), master: { djFilter: -7, crackle: 7, wobble: 7, pump: 7 } }

    expect(parseGroovebox(JSON.stringify(saved)).master).toMatchObject({
      djFilter: -1,
      crackle: 1,
      wobble: 1,
      pump: 1,
    })
  })

  it.each([
    ['nothing', null],
    ['text that is not JSON', '{"tempo": 12'],
    ['null', 'null'],
    ['a number', '5'],
    ['an empty object', '{}'],
    ['a list', '[]'],
    ['no tracks', '{"tracks":[]}'],
  ])('starts afresh with %s', (_name, json) => {
    expect(withoutIds(parseGroovebox(json))).toEqual(withoutIds(createGroovebox()))
  })

  it.each<[string, (saved: Damaged) => void]>([
    ['a tempo that is not a number', (saved) => (saved.tempo = '133')],
    ['a selected track that does not exist', (saved) => (saved.selectedTrack = 8)],
    ['a compression that is not an object', (saved) => (saved.compression = null)],
    ['master effects that are not an object', (saved) => (saved.master = 0.5)],
    ['a missing track', (saved) => saved.tracks.pop()],
    ['a track that is not an object', (saved) => (saved.tracks[3] = null)],
    ['a track without an id', (saved) => delete saved.tracks[3].id],
    ['a track without a sample URL', (saved) => delete saved.tracks[3].sampleUrl],
    ['a track of an unknown type', (saved) => (saved.tracks[3].type = 'cowbell')],
    ['a track without steps', (saved) => delete saved.tracks[3].steps],
    ['a track with too few steps', (saved) => saved.tracks[3].steps.pop()],
    ['a step that is not an object', (saved) => (saved.tracks[3].steps[2] = null)],
    ['a step without a velocity', (saved) => delete saved.tracks[3].steps[2].velocity],
    ['a step that is neither on nor off', (saved) => (saved.tracks[3].steps[2].active = 1)],
  ])('starts afresh with %s', (_name, damage) => {
    const saved = recognizable()
    damage(saved)

    expect(withoutIds(parseGroovebox(JSON.stringify(saved)))).toEqual(withoutIds(createGroovebox()))
  })

  it.each([
    [0, 40],
    [-10, 40],
    [999, 240],
  ])('brings a tempo of %i back to %i', (tempo, expected) => {
    expect(parseGroovebox(JSON.stringify({ ...recognizable(), tempo })).tempo).toBe(expected)
  })
})
