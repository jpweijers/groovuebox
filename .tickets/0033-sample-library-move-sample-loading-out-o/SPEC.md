# Sample library: move sample loading out of the AudioEngine

## Goal
`AudioEngine` loads samples and keeps its channels in step with the tracks, and the two share private maps and branches. Move loading into a **Sample library** (`src/audio/SampleLibrary.ts`) with a small interface. The engine asks it for samples and is told when one arrives or fails, and `useWaveform` loads through it instead of through the engine. Nothing you can hear changes.

## Decisions
- **One module-level `sampleLibrary`**, imported by the engine and `useWaveform`. No injected seam: tests fake `fetch` and `OfflineAudioContext` through `installFakeWebAudio`, as they do now.
- **Interface, four methods:**
  - `load(url): Promise<AudioBuffer>`: for the display. Always tries, also after a failure. Calls already in progress share one load. A failed load is not kept, so the next call tries again (today's `loadOnce`).
  - `prepare(urls): Promise<void>`: for `start()`. Forgets all failures, loads every non-empty URL, never rejects. A URL that fails is remembered as failed.
  - `sample(url): AudioBuffer | 'loading' | 'failed' | null`: for `updateChannels`. Synchronous. If the sample isn't there, it starts a background load, unless one is already running or the URL has failed. `''` gives `null` and never fetches.
  - `onSettled(listener)`: called after any load succeeds or fails, whichever method started it. A success clears that URL's failure.
- **Decoding without a click** moves with `fetchSample`: `OfflineAudioContext`, never an `AudioContext`.
- **The bitcrusher worklet stays in the engine**, with its own promise that is cleared on failure so the next `start` tries again. `crusherLoaded` and the start-attempt counter stay too.
- **The engine registers one `onSettled` listener** in place of `loadInBackground`. It updates the channels only when `output && state && crusherLoaded`, like `updateTracks` now.
- **`updateChannels` per track,** from `sampleLibrary.sample(track.sampleUrl)`:
  - an `AudioBuffer`: create the channel, or give the existing one the new sample.
  - `'loading'` or `null`: keep an existing channel as it is (the old sample keeps playing; a ringing hit rings out), create none.
  - `'failed'`: remove an existing channel, create none.
- **`start()`** awaits the crusher, then `sampleLibrary.prepare(track urls)`, then checks the start attempt as now.
- **Gone from the engine:** `loads`, `samples`, `failedSamples`, `loadOnce`, `loadInBackground`, `load`, `fetchSample`, `loadSample`.
- **One difference you might notice:** a sample the display loads after the engine's load failed reaches the engine at once through `onSettled`, not at its next `update`.

## Precedents to reuse
- The five tests in `describe('loading one sample')` in `AudioEngine.spec.ts`, which move to the library.
- `openEngine()` with `vi.resetModules()` plus a dynamic import, for a fresh module-level instance per test.
- `installFakeWebAudio`, `FakeAudioContext.instances`, `FakeOfflineAudioContext.instances` and `vi.mocked(fetch)` in `fakeWebAudio.ts`.
- Behaviour that must keep passing without changes: `describe('changing a sample')` in `AudioEngine.spec.ts`, and `describe('while samples are loading')` in `useGroovebox.spec.ts`. These tests may only swap `engine.loadSample(...)` for `sampleLibrary.load(...)`.

## Out of scope
- Copying channel data for the display stays in `useWaveform`.
- Removing a channel whose track's sample becomes `''` (see ticket 24).
- The other candidates from the architecture review: choke groups, the scheduler clock, make-up gain, save migration, hit shaping.

## Steps

- [ ] **1.** New `src/__tests__/SampleLibrary.spec.ts`. Move the five `loading one sample` tests there, written against `sampleLibrary.load` with a fresh module per test. Then add `src/audio/SampleLibrary.ts` with `load` and `fetchSample` moved from the engine, and have `audioEngine.loadSample` call `sampleLibrary.load` for now. (check: `pnpm exec vitest run src/__tests__/SampleLibrary.spec.ts src/__tests__/AudioEngine.spec.ts`, then `pnpm run check`)
- [ ] **2.** `sample`, `prepare` and `onSettled`, test first in `SampleLibrary.spec.ts`. `sample('')` is `null` and fetches nothing. `sample(url)` is `'loading'` and starts one fetch, a second call starts no other, then it gives the buffer. After a failure, `sample(url)` is `'failed'` and doesn't fetch again. `prepare` forgets failures and loads again, skips `''`, and resolves even when a load fails. `load` after a failure tries again, and when it succeeds `sample(url)` gives the buffer. `onSettled` is called once per finished load, success or failure, whichever method started it. (check: `pnpm exec vitest run src/__tests__/SampleLibrary.spec.ts`, then `pnpm run check`)
- [ ] **3.** The engine uses the library: `start` calls `prepare`, `updateChannels` follows the cases above, one `onSettled` listener replaces `loadInBackground`, the crusher keeps its own retrying promise, and the fields listed under "Gone from the engine" are removed except `loadSample`. Add to `describe('changing a sample')`: a track whose sample failed on `start` gets a channel and plays once `sampleLibrary.load` of that URL succeeds, without another `update`. And a track whose sample becomes `''` keeps its channel. (check: `pnpm exec vitest run src/__tests__/AudioEngine.spec.ts src/__tests__/useGroovebox.spec.ts`, with the existing `changing a sample` and `while samples are loading` tests unchanged, then `pnpm run check`)
- [ ] **4.** `useWaveform` loads with `sampleLibrary.load`, and `audioEngine.loadSample` is removed. Tests that called it use `sampleLibrary.load`. (check: `grep -rn loadSample src` finds only `SampleLibrary`-unrelated matches or none; `pnpm run check`)
