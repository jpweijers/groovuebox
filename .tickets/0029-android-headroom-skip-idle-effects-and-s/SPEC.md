# Android headroom: skip idle effects and stop per-frame allocations

## Goal
After ticket 28, every track still runs its bitcrusher worklet and its 2x-oversampled distortion, even at neutral settings and when silent. The mix waveform also allocates two 8192-sample arrays every animation frame. Skip the crusher and the distortion while they are at neutral, make an idle crusher return straight away, and reuse the measurement arrays. What you hear does not change.

## Decisions
- **Crusher and distortion are skipped separately.** Crusher: skipped while `bitDepth` is 16 and `sampleRateReduction` is 1 (their defaults). Distortion: skipped while `distortion` is 0. The order stays `input → [crusher] → [distortion] → filter`.
- **Hits connect to a new `input` gain** in `TrackChannel` instead of to the crusher. A helper rewires `input → … → filter` over the effects in use whenever one of the three settings changes. It does this by disconnecting `input`, the crusher and the distortion entirely and connecting them again: each has one place to go in the chain. `remove()` also disconnects `input`.
- **A skipped crusher is kept, only disconnected,** and not stopped. It keeps its parameter values and is wired straight back in. With the early return, an idle crusher costs one function call per 128 frames.
- **Rewiring happens at once, with no wait for a glide.** At neutral, both effects pass the sound unchanged (16-bit quantization; a distortion curve of 0 is identity), so switching while a setting is neutral is inaudible. A jump from a strong setting to neutral cuts over instantly, which the distortion's curve swap already does today.
- **The bitcrusher returns `true` without writing when `inputs[0]` is empty.** The browser hands out zero-filled outputs.
- **`oversample = '2x'` stays.** The bypass already removes its cost at drive 0, and distorted tracks keep their quality. (Ticket item 3 is dropped.)
- **`readMix()` reuses two arrays,** created with the analysers. `addMix` only reads them, so callers may not keep them between frames, and that is documented on `readMix()`.

## Precedents to reuse
- `fakeWebAudio.ts`: record nodes in lists on `FakeAudioContext`, like `convolvers` (ticket 28) and `crushers`. Add `filters` and `distortions`.
- Path checks like `isHeard()` and the `reaches`/`feeds` helpers in `describe('the shared reverb')`.
- Engine tests in `AudioEngine.spec.ts`, one `describe` per behaviour, set up through `audioEngine.update` like `the shared reverb`.
- Loading the worklet in a test: stub `AudioWorkletProcessor` and `registerProcessor`, as in `describe('Bitcrusher worklet')` in `sound-parameters.spec.ts`.

## Out of scope
- `latencyHint: 'playback'`, a shared delay bus, decoding at the context's sample rate.
- Changing or dropping the distortion's oversampling.
- Stopping and re-creating skipped crushers.
- After merging, by hand: listen on Android with 8 tracks playing.

## Steps

- [x] **1.** New `src/__tests__/Bitcrusher.spec.ts`: move `describe('Bitcrusher worklet')` from `sound-parameters.spec.ts` into it, with the stubbing in a helper the tests share. Add a test: `process()` with an empty `inputs[0]` returns `true` and leaves the output arrays as they were. Then make `Bitcrusher.process()` return early in that case. (check: `pnpm exec vitest run src/__tests__/Bitcrusher.spec.ts src/__tests__/sound-parameters.spec.ts`, then `pnpm run check`)
- [x] **2.** The fake records `filters` (from `createBiquadFilter`) and `distortions` (from `createWaveShaper`). Tests that use a track's crusher as "this track" in `isHeard`/`feeds`/`reaches` (`useGroovebox.spec.ts`, `the shared reverb`) use the track's filter instead. Tests about the crusher itself (its parameters, how many there are) stay as they are. No change to app code. (check: a new test in `fakeWebAudio.spec.ts` for both lists; `pnpm run check`)
- [x] **3.** `TrackChannel` gets the `input` gain and the rewiring helper, and skips the distortion at drive 0. (check: new `describe('skipping the distortion')` in `AudioEngine.spec.ts`: at drive 0 a hit's source reaches `master` without passing the distortion; at drive > 0 it passes it; back at 0 it is skipped again; in all cases the hit reaches `master`. Then `pnpm run check`)
- [x] **4.** Skip the crusher at neutral. (check: new `describe('skipping the bitcrusher')` in `AudioEngine.spec.ts`: at 16 bits and rate 1 a hit doesn't pass the crusher; with bit depth below 16, or rate above 1, it does; back at neutral it's skipped again; with crusher and drive both in use the order is crusher → distortion; the hit always reaches `master`; a skipped crusher isn't stopped. Then `pnpm run check`)
- [x] **5.** `readMix()` reuses its two arrays. (check: a new test in `describe('measuring the mix')`: two calls give the same `before` and `after` arrays, filled with the current measurement each time. Then `pnpm run check`)
