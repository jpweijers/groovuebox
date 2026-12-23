import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createGroovebox } from '@/domain/create.ts'
import { PRESETS, presetSampleUrl } from '@/domain/presets.ts'
import { toCompression, toTrackParameters } from '@/domain/sound-parameters.ts'
import type { PersistedState } from '@/domain/groovebox-state.interface.ts'
import type { Track } from '@/domain/track.interface.ts'
import {
  FakeAudioContext,
  type FakeGain,
  type FakeSource,
  installFakeStorage,
  installFakeWebAudio,
  isHeard,
} from './fakeWebAudio'
import { installFakeTickWorker } from './fakeWorker'

type Groovebox = ReturnType<(typeof import('@/composables/useGroovebox.ts'))['useGroovebox']>

/** Loads the app state from scratch, like a page reload with this saved groovebox. */
async function openWith(saved: unknown): Promise<Groovebox> {
  localStorage.setItem('groovebox', JSON.stringify(saved))
  vi.resetModules()
  const { useGroovebox } = await import('@/composables/useGroovebox.ts')
  return useGroovebox()
}

function savedGroovebox(change: (groovebox: PersistedState) => void = () => {}): PersistedState {
  const groovebox = createGroovebox()
  change(groovebox)
  return groovebox
}

/** How many tracks of the starting groove make sound: only those get a channel and load a sample. */
const SAMPLED_TRACKS = Object.values(PRESETS[0]!.tracks).filter((track) => track.sample).length

/** For each of those tracks, whether it passes `test`. */
function forSampledTracks(test: (index: number) => boolean): boolean[] {
  return Array.from({ length: SAMPLED_TRACKS }, (_, index) => test(index))
}

let groovebox: Groovebox | undefined

beforeEach(() => {
  vi.useFakeTimers()
  installFakeWebAudio()
  installFakeTickWorker()
  installFakeStorage()
})

afterEach(() => {
  groovebox?.stop()
  groovebox = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('saving the groovebox', () => {
  async function openAndWatchSaves() {
    groovebox = await openWith(savedGroovebox())
    const saves: PersistedState[] = []
    const setItem = localStorage.setItem.bind(localStorage)
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'groovebox') saves.push(JSON.parse(value) as PersistedState)
      setItem(key, value)
    })
    const { id } = groovebox.state.value.tracks[0]!
    const setVolume = (volume: number) => groovebox!.setTrackParameter(id, 'volume', volume)
    return { saves, setVolume }
  }

  afterEach(() => vi.restoreAllMocks())

  it('saves a burst of changes once, 500 ms after the last change, with the latest state', async () => {
    const { saves, setVolume } = await openAndWatchSaves()

    for (const volume of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      setVolume(volume)
      await nextTick()
      vi.advanceTimersByTime(100)
    }
    expect(saves).toHaveLength(0)

    vi.advanceTimersByTime(399)
    expect(saves).toHaveLength(0)

    vi.advanceTimersByTime(1)
    expect(saves).toHaveLength(1)
    expect(saves[0]!.tracks[0]!.volume).toBe(0.5)

    vi.advanceTimersByTime(5000)
    expect(saves).toHaveLength(1)
  })

  it('saves a pending change at once on pagehide', async () => {
    const { saves, setVolume } = await openAndWatchSaves()

    setVolume(0.3)
    await nextTick()
    window.dispatchEvent(new Event('pagehide'))

    expect(saves[saves.length - 1]?.tracks[0]!.volume).toBe(0.3)
  })

  it('saves a pending change at once when the page is hidden', async () => {
    const { saves, setVolume } = await openAndWatchSaves()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

    setVolume(0.3)
    await nextTick()
    document.dispatchEvent(new Event('visibilitychange'))

    expect(saves[saves.length - 1]?.tracks[0]!.volume).toBe(0.3)
  })
})

describe('opening a saved groovebox', () => {
  it('replaces a save from before track types with a fresh starting groove', async () => {
    const names = ['Kick', 'Snare', 'Close Hat', 'Open Hat', 'Jazz', 'Bass', 'Track 7', 'Track 8']
    const urls = ['kick', 'snare', 'hh', 'oh', 'jazz', 'bass_80_gm', '', '']
    const old = createGroovebox()
    const oldTracks = old.tracks.map(({ type: _type, ...track }, index) => ({
      ...track,
      name: names[index],
      sampleUrl: urls[index] ? `/samples/${urls[index]}.flac` : '',
      steps: track.steps.map(() => ({ active: true, velocity: 1 })),
    }))
    const { preset: _preset, ...oldState } = old

    groovebox = await openWith({ ...oldState, tempo: 150, tracks: oldTracks })

    const fresh = createGroovebox()
    expect(groovebox.state.value).toMatchObject({
      ...fresh,
      tracks: fresh.tracks.map(({ id: _id, ...track }) => track),
    })
    expect(groovebox.state.value.tracks.map((track) => track.id)).not.toEqual(
      oldTracks.map((track) => track.id),
    )
  })

  it('starts afresh when the save cannot be read', async () => {
    localStorage.setItem('groovebox', '{"tempo": 12')
    vi.resetModules()
    const { useGroovebox } = await import('@/composables/useGroovebox.ts')
    groovebox = useGroovebox()

    const { preset, tempo, tracks } = groovebox.state.value
    expect({ preset, tempo }).toEqual({ preset: 'Boom Bap', tempo: PRESETS[0]!.tempo })
    expect(tracks).toHaveLength(8)
  })

  it('keeps a current save as it is', async () => {
    const saved = savedGroovebox((state) => {
      state.tempo = 133
      state.selectedTrack = 5
      state.tracks[1]!.steps[3]!.active = true
      state.tracks[2]!.muted = true
    })

    groovebox = await openWith(saved)

    expect(groovebox.state.value).toMatchObject(saved)
  })

  it('fills in settings that older saves do not have', async () => {
    const { tempo, selectedTrack, tracks } = createGroovebox()
    const oldTracks = tracks.map(({ id, type, sampleUrl, volume, pan, steps, muted }) => ({
      id,
      type,
      sampleUrl,
      volume,
      pan,
      steps,
      muted,
    }))

    groovebox = await openWith({ tempo, selectedTrack, tracks: oldTracks })

    expect(groovebox.state.value.compression).toEqual(createGroovebox().compression)
    expect(groovebox.state.value.tracks[0]).toMatchObject({
      swing: 50,
      filter: 20_000,
      decay: 2_000,
      delayDivision: '1/4',
      bitDepth: 16,
      sampleRateReduction: 1,
    })
  })

  it('brings out-of-range values back into range', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[0]!.delayFeedback = 1
        tracks[0]!.sampleRateReduction = 0
      }),
    )

    expect(groovebox.state.value.tracks[0]).toMatchObject({
      delayFeedback: 0.95,
      sampleRateReduction: 1,
    })
  })

  it('applies the saved sound on play', async () => {
    const compression = { threshold: -40, ratio: 9, attack: 0.2, release: 0.6, makeup: 6 }
    groovebox = await openWith(
      savedGroovebox((saved) => {
        saved.tempo = 120
        saved.compression = compression
        Object.assign(saved.tracks[0]!, {
          bitDepth: 4,
          sampleRateReduction: 8,
          delay: 0.3,
          delayDivision: '1/4',
          delayFeedback: 0.6,
        })
      }),
    )

    await groovebox.play()

    const { compressor, crushers, delays } = FakeAudioContext.current
    expect(compressor.threshold.value).toBe(compression.threshold)
    expect(compressor.ratio.value).toBe(compression.ratio)
    expect(compressor.attack.value).toBe(compression.attack)
    expect(compressor.release.value).toBe(compression.release)
    expect(crushers[0]!.parameters.get('bitDepth')!.value).toBe(4)
    expect(crushers[0]!.parameters.get('sampleRateReduction')!.value).toBe(8)
    expect(delays[0]!.delayTime.value).toBe(0.5)
    expect(delays[0]!.feedback.gain.value).toBe(0.6)
  })
})

describe('the DJ filter', () => {
  it('follows its setting, kept within the limits', async () => {
    groovebox = await openWith(savedGroovebox())
    await groovebox.play()
    const context = FakeAudioContext.current
    const filters = context.filters.length

    groovebox.setMasterParameter('djFilter', -3)
    vi.advanceTimersToNextFrame()

    expect(groovebox.state.value.master.djFilter).toBe(-1)
    expect(context.filters).toHaveLength(filters + 2)
  })
})

describe('the selected track', () => {
  it('follows the selection and goes back to Kick on Clear All', async () => {
    groovebox = await openWith(savedGroovebox())
    expect(groovebox.selectedTrack.value.type).toBe('kick')

    groovebox.selectTrack(2)
    expect(groovebox.selectedTrack.value.type).toBe('closedHat')

    groovebox.resetAllTracks()
    expect(groovebox.selectedTrack.value.type).toBe('kick')
  })
})

describe('setting the tempo', () => {
  it('keeps the tempo between 40 and 240', async () => {
    groovebox = await openWith(savedGroovebox())

    groovebox.setBpm(10)
    expect(groovebox.state.value.tempo).toBe(40)

    groovebox.setBpm(500)
    expect(groovebox.state.value.tempo).toBe(240)
  })
})

describe('a track that does not exist', () => {
  it('changes nothing', async () => {
    groovebox = await openWith(savedGroovebox())
    const before = JSON.stringify(groovebox.state.value.tracks)

    groovebox.toggleStep('gone', 0)
    groovebox.setTrackVelocity('gone', 0, 0.5)
    groovebox.setTrackParameter('gone', 'volume', 0.5)
    groovebox.toggleMute('gone')

    expect(JSON.stringify(groovebox.state.value.tracks)).toBe(before)
    expect(groovebox.isTrackSoloed('gone')).toBe(false)
  })
})

describe('while playing', () => {
  it('keeps delays in time when the tempo changes', async () => {
    groovebox = await openWith(savedGroovebox((saved) => (saved.tempo = 120)))
    await groovebox.play()
    expect(FakeAudioContext.current.delays[0]!.delayTime.value).toBe(0.5)

    groovebox.setBpm(60)
    vi.advanceTimersToNextFrame()

    expect(FakeAudioContext.current.delays[0]!.delayTime.value).toBe(1)
  })

  it.each([
    ['1/4', 0.5],
    ['1/8', 0.25],
    ['1/8T', 0.5 / 3],
    ['1/16', 0.125],
  ] as const)('repeats a %s delay every %f s at 120 BPM', async (division, seconds) => {
    groovebox = await openWith(
      savedGroovebox((saved) => {
        saved.tempo = 120
        saved.tracks[0]!.delayDivision = division
      }),
    )
    await groovebox.play()

    expect(FakeAudioContext.current.delays[0]!.delayTime.value).toBeCloseTo(seconds)
  })

  it('sends a burst of changes within one frame to the engine once at once and once after the frame', async () => {
    groovebox = await openWith(savedGroovebox())
    await groovebox.play()
    vi.advanceTimersToNextFrame()

    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const update = audioEngine.update.bind(audioEngine)
    const volumes: number[] = []
    vi.spyOn(audioEngine, 'update').mockImplementation((state) => {
      volumes.push(state.tracks[0]!.volume)
      update(state)
    })

    const { id } = groovebox.state.value.tracks[0]!
    for (const volume of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      groovebox.setTrackParameter(id, 'volume', volume)
    }
    expect(volumes).toEqual([0.1])

    vi.advanceTimersToNextFrame()
    expect(volumes).toEqual([0.1, 0.5])

    vi.advanceTimersToNextFrame()
    vi.advanceTimersToNextFrame()
    expect(volumes).toEqual([0.1, 0.5])
  })

  it('never lets delay feedback sustain forever', async () => {
    groovebox = await openWith(savedGroovebox())
    await groovebox.play()

    const { id } = groovebox.state.value.tracks[0]!
    groovebox.setTrackParameter(id, 'delay', 0.3)
    groovebox.setTrackParameter(id, 'delayFeedback', 1)
    vi.advanceTimersToNextFrame()

    expect(FakeAudioContext.current.delays[0]!.feedback.gain.value).toBeLessThan(1)
  })

  it('cuts off a ringing sample in the same choke group', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[3]!.steps[0]!.active = true // Open Hat
        tracks[2]!.steps[1]!.active = true // Close Hat
      }),
    )
    await groovebox.play()
    const context = FakeAudioContext.current
    context.currentTime = 0.2
    vi.advanceTimersByTime(25)

    const [openHat, closedHat] = context.sources
    expect(closedHat!.startedAt).toBeGreaterThan(openHat!.startedAt!)
    expect(openHat!.stoppedAt).toBe(closedHat!.startedAt)
  })

  it('plays a hit with its velocity, pitch and decay', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[0]!.steps[0]!.active = true
        tracks[0]!.steps[0]!.velocity = 0.5
        tracks[0]!.pitch = 12
        tracks[1]!.steps[0]!.active = true
        tracks[1]!.decay = 500
      }),
    )
    await groovebox.play()
    vi.advanceTimersByTime(25)

    const [loud, short] = FakeAudioContext.current.sources
    const gain = loud!.outputs[0] as FakeGain
    expect(loud!.playbackRate.value).toBe(2)
    expect(gain.gain.value).toBe(0.5)
    expect(short!.stoppedAt).toBeCloseTo(short!.startedAt! + 0.5)
  })

  describe('when the app goes off and on screen', () => {
    let visibility: DocumentVisibilityState

    beforeEach(async () => {
      visibility = 'visible'
      vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
      groovebox = await openWith(
        savedGroovebox(({ tracks }) => {
          tracks[0]!.steps[0]!.active = true
        }),
      )
      await groovebox.play()
      listen(0.1)
    })

    afterEach(() => vi.restoreAllMocks())

    function becomes(state: DocumentVisibilityState) {
      visibility = state
      document.dispatchEvent(new Event('visibilitychange'))
    }

    /** Lets the clock run, so that hits become due and are heard. */
    function listen(seconds: number) {
      const context = FakeAudioContext.current
      for (let elapsed = 0; elapsed < seconds; elapsed += 0.025) {
        context.currentTime += 0.025
        vi.advanceTimersByTime(25)
      }
    }

    it('stops playing when iOS paused the audio, so that the next tap on Play wakes it', () => {
      expect(groovebox!.state.value.currentHits).not.toEqual({})
      FakeAudioContext.current.state = 'interrupted'

      becomes('visible')

      expect(groovebox!.state.value.isPlaying).toBe(false)
      expect(groovebox!.state.value.currentHits).toEqual({})
    })

    it('keeps playing when it comes back on screen and the audio still runs', () => {
      becomes('visible')

      expect(groovebox!.state.value.isPlaying).toBe(true)
    })

    it('stops playing when the app goes off screen, because iOS slows the timer down there', () => {
      expect(groovebox!.state.value.currentHits).not.toEqual({})

      becomes('hidden')

      expect(groovebox!.state.value.isPlaying).toBe(false)
      expect(groovebox!.state.value.currentHits).toEqual({})
    })

    it('changes nothing when the app goes off screen while stopped', () => {
      groovebox!.stop()
      const before = JSON.stringify(groovebox!.state.value)
      const stop = vi.spyOn(FakeAudioContext.current, 'close')

      becomes('hidden')

      expect(JSON.stringify(groovebox!.state.value)).toBe(before)
      expect(groovebox!.state.value.isPlaying).toBe(false)
      expect(stop).not.toHaveBeenCalled()
    })

    it('plays again after one tap on Play', async () => {
      FakeAudioContext.current.state = 'interrupted'
      becomes('visible')
      const context = FakeAudioContext.current
      const heardBefore = context.sources.length

      await groovebox!.play()
      listen(0.1)

      expect(context.state).toBe('running')
      expect(groovebox!.state.value.isPlaying).toBe(true)
      expect(context.sources.length).toBeGreaterThan(heardBefore)
      expect(groovebox!.state.value.currentHits).not.toEqual({})
    })
  })
})

describe('Clear All', () => {
  it('restores the default groovebox and can play again', async () => {
    groovebox = await openWith(savedGroovebox((saved) => (saved.tempo = 120)))
    await groovebox.play()

    groovebox.resetAllTracks()
    expect(groovebox.state.value).toMatchObject({ tempo: PRESETS[0]!.tempo, isPlaying: false })

    groovebox.toggleStep(groovebox.state.value.tracks[0]!.id, 0)
    vi.advanceTimersToNextFrame()
    await groovebox.play()

    const { crushers, sources, delays } = FakeAudioContext.current
    expect(sources).toHaveLength(1)
    expect(isHeard(sources[0]!)).toBe(true)
    expect(delays[delays.length - 1]!.delayTime.value).toBeCloseTo(60 / PRESETS[0]!.tempo)
    expect(crushers).toHaveLength(2 * SAMPLED_TRACKS)
  })

  it('stays on the current preset, with its samples and tempo, and clears the rest', async () => {
    groovebox = await openWith(savedGroovebox())
    groovebox.nextPreset()
    const house = PRESETS[1]!
    expect(groovebox.state.value.preset).toBe(house.name)

    groovebox.resetAllTracks()

    const { preset, tempo, compression, tracks } = groovebox.state.value
    expect(preset).toBe(house.name)
    expect(tempo).toBe(house.tempo)
    expect(compression).toEqual(toCompression())
    for (const track of tracks) {
      expect(track).toMatchObject({
        ...toTrackParameters(),
        sampleUrl: presetSampleUrl(house, track.type),
        muted: false,
      })
      expect(track.steps.some((step) => step.active)).toBe(false)
    }
  })

  it('silences and shuts down the old channels without loading samples again', async () => {
    groovebox = await openWith(savedGroovebox())
    await groovebox.play()
    const oldCrushers = [...FakeAudioContext.current.crushers]
    const oldFilters = [...FakeAudioContext.current.filters]
    expect(oldFilters.every((filter) => isHeard(filter))).toBe(true)

    groovebox.resetAllTracks()
    vi.advanceTimersToNextFrame()
    await groovebox.play()

    expect(oldFilters.some((filter) => isHeard(filter))).toBe(false)
    expect(oldCrushers.every((crusher) => crusher.stopped)).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(SAMPLED_TRACKS)
    expect(FakeAudioContext.instances).toHaveLength(1)
  })
})

describe('Reset to the starting groove', () => {
  function wrecked(saved: PersistedState) {
    saved.tempo = 200
    saved.compression = { threshold: -50, ratio: 20, attack: 0.5, release: 0.9, makeup: 12 }
    for (const track of saved.tracks) {
      track.steps = track.steps.map(() => ({ active: false, velocity: 1 }))
      track.muted = true
      track.distortion = 1
    }
  }

  it('keeps playing, with the scheduler still running', async () => {
    groovebox = await openWith(savedGroovebox(wrecked))
    await groovebox.play()
    const context = FakeAudioContext.current

    groovebox.resetToStartingGroove()

    expect(groovebox.state.value.isPlaying).toBe(true)
    for (let elapsed = 0; elapsed < 1; elapsed += 0.025) {
      context.currentTime += 0.025
      vi.advanceTimersByTime(25)
    }
    // The crackle of the preset is a source too, but it doesn't need the scheduler
    expect(context.sources.filter(({ loop }) => !loop).length).toBeGreaterThan(0)
  })

  it('stays stopped when it was stopped', async () => {
    groovebox = await openWith(savedGroovebox(wrecked))

    groovebox.resetToStartingGroove()

    expect(groovebox.state.value.isPlaying).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('brings back Boom Bap, keeps the track ids and clears solo', async () => {
    groovebox = await openWith(savedGroovebox(wrecked))
    const ids = groovebox.state.value.tracks.map(({ id }) => id)
    groovebox.toggleSolo(ids[1]!)

    groovebox.resetToStartingGroove()

    const { tempo, tracks, soloedTrackIds, compression } = groovebox.state.value
    expect(tempo).toBe(PRESETS[0]!.tempo)
    expect(tracks.map(({ id }) => id)).toEqual(ids)
    expect(soloedTrackIds).toEqual([])
    expect(compression).toEqual(createGroovebox().compression)
    expect(tracks[0]!.steps.filter((step) => step.active)).toHaveLength(3)
    expect(tracks.every((track) => !track.muted && track.distortion === 0)).toBe(true)
  })

  it('sends the new state to the engine', async () => {
    groovebox = await openWith(savedGroovebox(wrecked))
    await groovebox.play()
    const { compressor, crushers, filters, delays } = FakeAudioContext.current
    const oldCrushers = [...crushers]

    groovebox.resetToStartingGroove()
    vi.advanceTimersToNextFrame()

    expect(compressor.threshold.value).toBe(-18)
    expect(compressor.ratio.value).toBe(2)
    expect(delays[0]!.delayTime.value).toBeCloseTo(60 / PRESETS[0]!.tempo)
    expect(crushers).toEqual(oldCrushers)
    expect(filters.every((filter) => isHeard(filter))).toBe(true)
  })

  it('is saved under groovebox', async () => {
    groovebox = await openWith(savedGroovebox(wrecked))

    groovebox.resetToStartingGroove()
    await nextTick()
    vi.advanceTimersByTime(500)

    const saved = JSON.parse(localStorage.getItem('groovebox')!) as PersistedState
    expect(saved.tempo).toBe(PRESETS[0]!.tempo)
    expect(saved.tracks.map(({ id }) => id)).toEqual(
      groovebox.state.value.tracks.map(({ id }) => id),
    )
    expect(saved.tracks[1]!.steps[4]).toEqual({ active: true, velocity: 1 })
  })
})

describe('switching presets', () => {
  it('goes from Boom Bap through House, Techno, Drill, Jazz, Blues, Neo Soul, Afro House, Drum & Bass, UK Garage, Dubstep, Moombahton, Soul, Trip Hop and Christmas, and wraps around both ways', async () => {
    groovebox = await openWith(savedGroovebox())
    const names: string[] = []

    for (let switches = 0; switches < PRESETS.length; switches++) {
      groovebox.nextPreset()
      names.push(groovebox.state.value.preset)
    }
    expect(names).toEqual([
      'House',
      'Techno',
      'Drill',
      'Jazz',
      'Blues',
      'Neo Soul',
      'Afro House',
      'Drum & Bass',
      'UK Garage',
      'Dubstep',
      'Moombahton',
      'Soul',
      'Trip Hop',
      'Christmas',
      'Boom Bap',
    ])

    groovebox.previousPreset()
    expect(groovebox.state.value.preset).toBe('Christmas')
    expect(groovebox.state.value.tempo).toBe(77)
    groovebox.nextPreset()
    expect(groovebox.state.value.preset).toBe('Boom Bap')
    expect(groovebox.state.value.tempo).toBe(PRESETS[0]!.tempo)
  })

  it('loads the preset with its samples, keeping the track ids and the selected track, and clears solo', async () => {
    groovebox = await openWith(savedGroovebox((saved) => (saved.selectedTrack = 5)))
    const ids = groovebox.state.value.tracks.map(({ id }) => id)
    groovebox.toggleSolo(ids[1]!)

    groovebox.nextPreset()

    const { tracks, soloedTrackIds, selectedTrack, tempo } = groovebox.state.value
    expect(tempo).toBe(115)
    expect(tracks.map(({ id }) => id)).toEqual(ids)
    expect(selectedTrack).toBe(5)
    expect(soloedTrackIds).toEqual([])
    expect(tracks.map(({ sampleUrl }) => sampleUrl)).toEqual(
      tracks.map(({ type }) => presetSampleUrl(PRESETS[1]!, type)),
    )
  })

  it('keeps playing when it was playing', async () => {
    groovebox = await openWith(savedGroovebox())
    await groovebox.play()

    groovebox.nextPreset()

    expect(groovebox.state.value.isPlaying).toBe(true)
  })

  it('stays stopped when it was stopped', async () => {
    groovebox = await openWith(savedGroovebox())

    groovebox.previousPreset()

    expect(groovebox.state.value.isPlaying).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('makes Reset go back to the current preset', async () => {
    groovebox = await openWith(savedGroovebox())
    groovebox.nextPreset()
    groovebox.setBpm(170)
    groovebox.toggleStep(groovebox.state.value.tracks[0]!.id, 1)

    groovebox.resetToStartingGroove()

    const { preset, tempo, tracks } = groovebox.state.value
    expect(preset).toBe('House')
    expect(tempo).toBe(115)
    expect(tracks[0]!.steps.filter((step) => step.active)).toHaveLength(4)
  })
})

describe('the current hits', () => {
  /** Lets the clock run, so that hits become due and are heard. */
  function listen(seconds: number) {
    const context = FakeAudioContext.current
    for (let elapsed = 0; elapsed < seconds; elapsed += 0.025) {
      context.currentTime += 0.025
      vi.advanceTimersByTime(25)
    }
  }

  const hitTracks = () => Object.keys(groovebox!.state.value.currentHits)

  it('has the hit of a track from the moment it is heard', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[0]!.steps[0]!.active = true
        tracks[0]!.pitch = 12
        tracks[0]!.attack = 40
        tracks[0]!.hold = 50
        tracks[0]!.decay = 500
      }),
    )
    expect(groovebox.state.value.currentHits).toEqual({})

    await groovebox.play()
    expect(groovebox.state.value.currentHits).toEqual({})
    listen(0.1)

    expect(groovebox.state.value.currentHits).toEqual({
      [groovebox.state.value.tracks[0]!.id]: {
        startedAt: expect.any(Number),
        pitch: 12,
        attack: 40,
        hold: 50,
        decay: 500,
        presetTempo: null,
        speed: 1,
        speedSince: expect.any(Number),
        playedBefore: 0,
      },
    })
  })

  it('has the hit of a muted track too', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[0]!.steps[0]!.active = true
        tracks[0]!.muted = true
      }),
    )
    await groovebox.play()
    listen(0.1)

    expect(hitTracks()).toEqual([groovebox.state.value.tracks[0]!.id])
  })

  it('clears on stop', async () => {
    groovebox = await openWith(savedGroovebox(({ tracks }) => (tracks[0]!.steps[0]!.active = true)))
    await groovebox.play()
    listen(0.1)
    expect(hitTracks()).toHaveLength(1)

    groovebox.stop()

    expect(groovebox.state.value.currentHits).toEqual({})
  })

  it('clears on Clear All', async () => {
    groovebox = await openWith(savedGroovebox(({ tracks }) => (tracks[0]!.steps[0]!.active = true)))
    await groovebox.play()
    listen(0.1)
    expect(hitTracks()).toHaveLength(1)

    groovebox.resetAllTracks()

    expect(groovebox.state.value.currentHits).toEqual({})
  })

  it('clears a track that is choked by another one in its group', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[3]!.steps[0]!.active = true // Open Hat
        tracks[2]!.steps[1]!.active = true // Close Hat
      }),
    )
    const [, , closeHat, openHat] = groovebox.state.value.tracks
    await groovebox.play()

    listen(0.1)
    expect(hitTracks()).toEqual([openHat!.id])

    listen(0.2)
    expect(hitTracks()).toEqual([closeHat!.id])
  })

  it('leaves tracks outside the choke group alone', async () => {
    groovebox = await openWith(
      savedGroovebox(({ tracks }) => {
        tracks[0]!.steps[0]!.active = true // Kick
        tracks[2]!.steps[1]!.active = true // Close Hat
      }),
    )
    await groovebox.play()
    listen(0.3)

    expect(hitTracks()).toHaveLength(2)
  })
})

describe('mute and solo', () => {
  async function openAndListen(change?: (saved: PersistedState) => void) {
    groovebox = await openWith(savedGroovebox(change))
    await groovebox.play()
    const ids = groovebox.state.value.tracks.map(({ id }) => id)
    const heard = () => FakeAudioContext.current.filters.map((filter) => isHeard(filter))
    return { groovebox, ids, heard }
  }

  it('applies a saved mute on play', async () => {
    const { heard } = await openAndListen((saved) => (saved.tracks[1]!.muted = true))
    expect(heard()).toEqual(forSampledTracks((index) => index !== 1))
  })

  it('lets only the soloed track through, even if it is muted', async () => {
    const { groovebox, ids, heard } = await openAndListen()
    groovebox.toggleMute(ids[0]!)
    vi.advanceTimersToNextFrame()
    expect(heard()).toEqual(forSampledTracks((index) => index !== 0))

    groovebox.toggleSolo(ids[0]!)
    vi.advanceTimersToNextFrame()
    expect(heard()).toEqual(forSampledTracks((index) => index === 0))

    groovebox.toggleSolo(ids[0]!)
    vi.advanceTimersToNextFrame()
    expect(heard()).toEqual(forSampledTracks((index) => index !== 0))
  })
})

describe('while samples are loading', () => {
  /** Opens a groovebox with an active step, and holds its samples back until `finish`. */
  async function openWithSlowSamples() {
    let finish!: () => void
    const ready = new Promise<void>((resolve) => (finish = resolve))
    const respond = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (...args) => {
      await ready
      return respond(...args)
    })
    groovebox = await openWith(savedGroovebox(({ tracks }) => (tracks[0]!.steps[0]!.active = true)))
    return { groovebox, finish }
  }

  it('lights Play straight away and ignores a second press', async () => {
    const { groovebox, finish } = await openWithSlowSamples()
    const playing = groovebox.play()
    expect(groovebox.state.value.isPlaying).toBe(true)

    await groovebox.play()
    expect(FakeAudioContext.current.sources).toHaveLength(0)

    finish()
    await playing
    expect(FakeAudioContext.current.sources).toHaveLength(1)
  })

  it.each(['stop', 'resetAllTracks'] as const)('%s cancels Play', async (cancel) => {
    const { groovebox, finish } = await openWithSlowSamples()
    const playing = groovebox.play()

    groovebox[cancel]()
    finish()
    await playing
    vi.advanceTimersByTime(100)

    expect(groovebox.state.value.isPlaying).toBe(false)
    expect(FakeAudioContext.current.sources).toHaveLength(0)
  })

  it('plays once when Play is pressed again after Stop', async () => {
    const { groovebox, finish } = await openWithSlowSamples()
    const first = groovebox.play()
    groovebox.stop()
    const second = groovebox.play()

    finish()
    await Promise.all([first, second])

    expect(groovebox.state.value.isPlaying).toBe(true)
    expect(FakeAudioContext.current.sources).toHaveLength(1)
    expect(fetch).toHaveBeenCalledTimes(SAMPLED_TRACKS)
  })

  it('keeps playing when a sample fails to load, and tries it again on the next Play', async () => {
    groovebox = await openWith(savedGroovebox())
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await groovebox.play()
    expect(groovebox.state.value.isPlaying).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(SAMPLED_TRACKS)

    groovebox.stop()
    await groovebox.play()
    expect(fetch).toHaveBeenCalledTimes(SAMPLED_TRACKS + 1)
  })
})

describe('starting the sound', () => {
  it('resumes the audio inside the tap on Play, before anything is awaited', async () => {
    // iOS only lets a suspended context resume during the tap itself
    const resumed: string[] = []
    class SuspendedAudioContext extends FakeAudioContext {
      override state = 'suspended'
      override async resume() {
        resumed.push(this.state)
        this.state = 'running'
      }
    }
    vi.stubGlobal('AudioContext', SuspendedAudioContext)
    groovebox = await openWith(savedGroovebox())

    const playing = groovebox.play()
    expect(resumed).toEqual(['suspended'])

    await playing
    expect(resumed).toHaveLength(1)
  })

  it('turns Play off again when the crusher cannot be loaded, and tries it again on the next Play', async () => {
    let offline = true
    class OfflineOnceAudioContext extends FakeAudioContext {
      override readonly audioWorklet = {
        addModule: async () => {
          if (offline) throw new Error('offline')
          this.workletLoaded = true
        },
      }
    }
    vi.stubGlobal('AudioContext', OfflineOnceAudioContext)
    groovebox = await openWith(savedGroovebox(({ tracks }) => (tracks[0]!.steps[0]!.active = true)))

    await expect(groovebox.play()).rejects.toThrow('offline')
    expect(groovebox.state.value.isPlaying).toBe(false)

    offline = false
    await groovebox.play()
    expect(groovebox.state.value.isPlaying).toBe(true)
    expect(FakeAudioContext.current.sources).toHaveLength(1)
  })
})

describe('varispeed', () => {
  const PRESET_TEMPO = PRESETS[0]!.tempo

  /** The playback rate of the first hit of each of the eight tracks, T01 first. */
  async function firstSpeeds({ tempo = PRESET_TEMPO, pitch = 0, preset = PRESETS[0]!.name } = {}) {
    groovebox = await openWith(
      savedGroovebox((state) => {
        Object.assign(state, { tempo, preset })
        for (const track of state.tracks) {
          Object.assign(track, { sampleUrl: state.tracks[0]!.sampleUrl, pitch, offset: 0 })
          track.steps.forEach((step, index) => (step.active = index === 0))
        }
      }),
    )
    await groovebox.play()

    return FakeAudioContext.current.sources
      .filter((source) => !source.loop)
      .map((source) => source.playbackRate.events[0]!.value)
  }

  it("leaves the speed to PITCH at the preset's tempo", async () => {
    expect(await firstSpeeds()).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
    groovebox!.stop()

    FakeAudioContext.instances = []
    expect(await firstSpeeds({ pitch: 12 })).toEqual([2, 2, 2, 2, 2, 2, 2, 2])
  })

  it('plays T05–T08 twice as fast at double the tempo, and T01–T04 as before', async () => {
    expect(await firstSpeeds({ tempo: PRESET_TEMPO * 2 })).toEqual([1, 1, 1, 1, 2, 2, 2, 2])
  })

  it('multiplies the speed of PITCH and tempo', async () => {
    expect(await firstSpeeds({ tempo: PRESET_TEMPO * 2, pitch: 12 })).toEqual([
      2, 2, 2, 2, 4, 4, 4, 4,
    ])
  })

  it("measures the tempo against the current preset's", async () => {
    const { name, tempo } = PRESETS[1]!
    expect(tempo).not.toBe(PRESET_TEMPO)

    expect(await firstSpeeds({ preset: name, tempo })).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
  })

  it("measures it against the first preset's tempo when the preset's name is unknown", async () => {
    expect(await firstSpeeds({ preset: 'Gone', tempo: PRESET_TEMPO * 2 })).toEqual([
      1, 1, 1, 1, 2, 2, 2, 2,
    ])
  })

  describe('a sounding hit', () => {
    const STEP = 60 / PRESET_TEMPO / 4

    /** Plays one track at the preset's tempo, with a hit on the first step of every fourth bar. */
    async function playLoop(index: number, settings: Partial<Track> = {}) {
      groovebox = await openWith(
        savedGroovebox((state) => {
          state.tracks.forEach((track, trackIndex) => {
            track.steps.forEach((step, stepIndex) => {
              step.active = trackIndex === index && stepIndex === 0
            })
          })
          Object.assign(state.tracks[index]!, { pitch: 0, offset: 0, bars: 4, ...settings })
        }),
      )
      await groovebox.play()
      return { groovebox, hits: () => context().sources.filter((source) => !source.loop) }
    }

    const context = () => FakeAudioContext.current

    function listen(seconds: number) {
      const end = context().currentTime + seconds
      while (context().currentTime < end) {
        context().currentTime += 0.025
        vi.advanceTimersByTime(25)
      }
    }

    const speeds = (source: FakeSource) => source.playbackRate.events.map(({ value }) => value)

    /** How many seconds of its sample a hit has played at `end`. */
    function playedSeconds(source: FakeSource, end: number): number {
      const changes = source.playbackRate.events
      return changes.reduce((played, { value, time }, index) => {
        const until = changes[index + 1]?.time ?? end
        return played + value * (until - time)
      }, 0)
    }

    it('changes speed at the next scheduled step', async () => {
      const { groovebox, hits } = await playLoop(4)
      listen(STEP * 2.5)

      groovebox.setBpm(PRESET_TEMPO * 2)
      listen(STEP * 2)

      const { events } = hits()[0]!.playbackRate
      expect(events.map(({ value }) => value)).toEqual([1, 2])
      const steps = (events[1]!.time - hits()[0]!.startedAt!) / STEP
      // Two and a half steps in, step 3 is still to come, and it is scheduled at most 0.1 s ahead
      expect(steps).toBeCloseTo(3)
    })

    it('plays a four-bar loop exactly once in 64 steps while the tempo turns', async () => {
      const { groovebox, hits } = await playLoop(4)

      for (const tempo of [90, 163, 240, 240, 40, 61, 100]) {
        listen(0.33)
        groovebox.setBpm(tempo)
      }
      for (let tries = 0; hits().length < 2 && tries < 100; tries++) listen(0.5)

      const [loop, next] = hits()
      expect(speeds(loop!)).toHaveLength(7)
      expect(playedSeconds(loop!, next!.startedAt!)).toBeCloseTo(64 * STEP, 6)
    })

    it('misses no change when it starts before its step', async () => {
      const { groovebox, hits } = await playLoop(4, { offset: -100, bars: 1 })
      listen(STEP * 14.2)

      // Its second hit is due 100 ms before the step at which the new tempo starts
      while (context().currentTime < hits()[0]!.startedAt! + STEP * 16 - 0.19) {
        listen(0.025)
      }
      groovebox.setBpm(PRESET_TEMPO * 2)
      listen(STEP * 2)

      const { startedAt, playbackRate } = hits()[1]!
      expect(playbackRate.events.map(({ value }) => value)).toEqual([1, 2])
      expect(playbackRate.events[1]!.time - startedAt!).toBeCloseTo(0.1)
    })

    it('starts at the tempo of its own time when it plays later than its step', async () => {
      const { groovebox, hits } = await playLoop(4, { offset: 100, swing: 75, bars: 1 })
      const { id } = groovebox.state.value.tracks[4]!
      groovebox.toggleStep(id, 0)
      groovebox.toggleStep(id, 2)
      groovebox.stop()
      context().sources.length = 0
      await groovebox.play()

      // Step 2 swings to a step later, plus 100 ms: past step 3, which brings the new tempo
      listen(STEP * 2.2)
      groovebox.setBpm(PRESET_TEMPO * 2)
      listen(STEP * 3)

      expect(speeds(hits()[0]!)).toEqual([2])
    })

    it('schedules nothing while the tempo stays the same', async () => {
      const { groovebox, hits } = await playLoop(4)
      listen(STEP * 4)

      groovebox.setBpm(PRESET_TEMPO)
      listen(STEP * 4)

      expect(speeds(hits()[0]!)).toEqual([1])
    })

    it.each([0, 1, 2, 3])('keeps its speed on track index %i', async (index) => {
      const { groovebox, hits } = await playLoop(index)
      listen(STEP * 2)

      groovebox.setBpm(PRESET_TEMPO * 2)
      listen(STEP * 4)

      expect(speeds(hits()[0]!)).toEqual([1])
    })

    it('tells the display the new speed when it is heard', async () => {
      const { groovebox } = await playLoop(4)
      listen(STEP * 2.5)
      const current = () => groovebox.state.value.currentHits[groovebox.state.value.tracks[4]!.id]!
      const { startedAt } = current()

      groovebox.setBpm(PRESET_TEMPO * 2)
      expect(current().speed).toBe(1)
      listen(STEP * 2)

      const { speed, speedSince, playedBefore, presetTempo } = current()
      expect({ speed, presetTempo }).toEqual({ speed: 2, presetTempo: PRESET_TEMPO })
      // At its own speed until then, which counts as far as it got
      expect(playedBefore).toBeCloseTo((speedSince - startedAt) / 1000)
      expect(playedBefore).toBeGreaterThan(STEP * 2.5)
    })

    it('starts the display at the speed of the tempo', async () => {
      const { groovebox } = await playLoop(4)
      groovebox.stop()
      groovebox.setBpm(PRESET_TEMPO * 2)
      await groovebox.play()
      listen(STEP * 2)

      expect(Object.values(groovebox.state.value.currentHits)).toEqual([
        expect.objectContaining({ speed: 2, playedBefore: 0 }),
      ])
    })

    it('keeps the PITCH it started with', async () => {
      const { groovebox, hits } = await playLoop(4, { pitch: 12 })
      listen(STEP * 2)

      groovebox.setTrackParameter(groovebox.state.value.tracks[4]!.id, 'pitch', 0)
      groovebox.setBpm(PRESET_TEMPO * 2)
      listen(STEP * 4)

      expect(speeds(hits()[0]!)).toEqual([2, 4])
    })

    it('follows the tempo of another preset, measured against its own', async () => {
      const { groovebox, hits } = await playLoop(4)
      listen(STEP * 2)

      groovebox.nextPreset()
      listen(STEP * 3)

      expect(groovebox.state.value.tempo).toBe(PRESETS[1]!.tempo)
      expect(speeds(hits()[0]!)).toEqual([1, PRESETS[1]!.tempo / PRESET_TEMPO])
    })
  })
})

describe('performance buttons', () => {
  it('are held until released, and never saved', async () => {
    groovebox = await openWith(savedGroovebox())

    groovebox.holdButton('fill')
    groovebox.holdButton('fill')
    expect(groovebox.state.value.heldButtons).toEqual(['fill'])
    await nextTick()
    vi.advanceTimersByTime(500)
    expect(localStorage.getItem('groovebox')).not.toContain('heldButtons')

    groovebox.releaseButton('fill')
    expect(groovebox.state.value.heldButtons).toEqual([])
  })

  it('stay held through Clear All, another preset and Stop', async () => {
    groovebox = await openWith(savedGroovebox())
    groovebox.holdButton('fill')

    groovebox.resetAllTracks()
    groovebox.nextPreset()
    groovebox.stop()

    expect(groovebox.state.value.heldButtons).toEqual(['fill'])
  })

  it('are all released when the page is hidden', async () => {
    groovebox = await openWith(savedGroovebox())
    groovebox.holdButton('fill')

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))

    expect(groovebox.state.value.heldButtons).toEqual([])
    vi.restoreAllMocks()
  })

  it.each([
    // The snare's only step is the first. FILL adds hits to it
    { button: 'fill', activeStep: 0 },
    // Held from Play on, REPEAT repeats the last two steps of the bar
    { button: 'repeat', activeStep: 14 },
  ] as const)('plays more of the snare while $button is held', async ({ button, activeStep }) => {
    groovebox = await openWith(
      savedGroovebox((saved) => {
        saved.tracks[1]!.steps[activeStep]!.active = true
      }),
    )
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    const playSample = vi.spyOn(audioEngine, 'playSample')
    const snare = groovebox.state.value.tracks[1]!.id

    groovebox.holdButton(button)
    await groovebox.play()
    const audio = FakeAudioContext.current
    // Half a bar at the starting tempo
    for (let time = 0; time < 120 / groovebox.state.value.tempo; time += 0.025) {
      audio.currentTime += 0.025
      vi.advanceTimersByTime(25)
    }

    expect(playSample.mock.calls.filter(([hit]) => hit.trackId === snare).length).toBeGreaterThan(1)
  })

  describe('THROW', () => {
    it('throws the track that was selected at the press, also after selecting another', async () => {
      groovebox = await openWith(savedGroovebox())
      const { audioEngine } = await import('@/audio/AudioEngine.ts')
      await groovebox.play()
      const update = vi.spyOn(audioEngine, 'update')
      const thrown = () => update.mock.lastCall![0].thrownTrackId
      const snare = groovebox.state.value.tracks[1]!.id

      groovebox.selectTrack(1)
      groovebox.holdButton('throw')
      vi.advanceTimersToNextFrame()
      expect(thrown()).toBe(snare)

      groovebox.selectTrack(2)
      vi.advanceTimersToNextFrame()
      expect(groovebox.state.value.thrownTrackId).toBe(snare)

      groovebox.releaseButton('throw')
      vi.advanceTimersToNextFrame()
      expect(thrown()).toBeNull()
    })

    it('does nothing while stopped', async () => {
      groovebox = await openWith(savedGroovebox())

      groovebox.holdButton('throw')

      expect(groovebox.state.value.heldButtons).toEqual(['throw'])
      expect(groovebox.state.value.thrownTrackId).toBeNull()
    })

    it('keeps the throw when another button is let go', async () => {
      groovebox = await openWith(savedGroovebox())
      await groovebox.play()
      groovebox.holdButton('throw')
      groovebox.holdButton('fill')

      groovebox.releaseButton('fill')

      expect(groovebox.state.value.thrownTrackId).toBe(groovebox.state.value.tracks[0]!.id)
    })

    it('ends when the page is hidden', async () => {
      groovebox = await openWith(savedGroovebox())
      await groovebox.play()
      groovebox.holdButton('throw')

      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))

      expect(groovebox.state.value.thrownTrackId).toBeNull()
      vi.restoreAllMocks()
    })
  })

  it('passes the held buttons on to the engine, for TAPE', async () => {
    groovebox = await openWith(savedGroovebox())
    const { audioEngine } = await import('@/audio/AudioEngine.ts')
    await groovebox.play()
    vi.advanceTimersToNextFrame()
    const update = vi.spyOn(audioEngine, 'update')

    groovebox.holdButton('tape')
    vi.advanceTimersToNextFrame()

    expect(update.mock.lastCall![0].heldButtons).toEqual(['tape'])
  })
})
