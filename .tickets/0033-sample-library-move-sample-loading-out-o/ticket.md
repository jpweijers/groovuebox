---
id: 33
title: "Sample library: move sample loading out of the AudioEngine"
status: spec'd
created: 2026-12-20
updated: 2026-12-20
---
`AudioEngine` (`src/audio/AudioEngine.ts`) is the most-changed file (tickets 23, 27, 28, 29) and holds two modules in one: sample loading (`loads`, `samples`, `failedSamples`, `loadOnce`, `loadInBackground`, `load`, `fetchSample`, `loadSample`) and channel reconciliation (`updateChannels`). The loading state is read in the same branches that create, swap and remove channels, and `useWaveform` depends on the engine only to load samples.

Move loading into a **Sample library** (see `GLOSSARY.md`): `src/audio/SampleLibrary.ts`, one module-level `sampleLibrary` with four methods:

- `load(url): Promise<AudioBuffer>` for the display. Always tries, also after a failure. Concurrent calls share one load.
- `prepare(urls): Promise<void>` for `start()`. Forgets all failures, loads every non-empty URL, never rejects.
- `sample(url): AudioBuffer | 'loading' | 'failed' | null` for `updateChannels`. Synchronous. Starts a background load unless one is running or the URL has failed. `''` gives `null`.
- `onSettled(listener)`: the engine registers once; called after any load succeeds or fails. A success clears that URL's failure.

The engine keeps the bitcrusher worklet (with its own retry-on-next-start promise), `crusherLoaded`, the start-attempt counter, and its listener guard (`output && state && crusherLoaded`). `useWaveform` switches to `sampleLibrary.load`. Nothing you can hear changes. `null` is handled like `'loading'`: an existing channel stays (a ringing hit rings out), none is created.

Architecture review decision (2026-12-20): no injected seam; `fetch` and `OfflineAudioContext`, faked by `installFakeWebAudio`, are the seam tests use.

Only noticeable difference: a sample the display loads after the engine's load failed now reaches the engine right away through `onSettled`, instead of at its next `update`.
