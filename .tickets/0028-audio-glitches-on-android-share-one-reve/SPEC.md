# Audio glitches on Android: share one reverb across all tracks

## Goal
Android glitches because every `TrackChannel` runs its own 2-second stereo `ConvolverNode`, so 8 tracks run 8 convolvers. They never go idle, because the bitcrusher always outputs samples. Replace them with one shared reverb in `AudioEngine`. Every track feeds it through its own `reverbSend`, and its output goes into `master`. The reverb knob, mute, solo and track removal keep working as they do now, and the mix stays compressed and measured as a whole.

## Decisions
- **The send comes after mute:** `preReverbMix → mute → output` and `mute → reverbSend → shared convolver`. One mute gain silences both the dry sound and what goes into the reverb. The wet sound already in the shared reverb rings out, which is acceptable.
- The shared convolver lives in `Output` (`AudioEngine.ts`) with the impulse from `createReverbImpulse`. It connects to `master`, so it is compressed and measured like everything else.
- `TrackChannel` takes the shared reverb's input node instead of `reverbImpulse`. It has no convolver of its own anymore.
- `TrackChannel.remove()` disconnects only its own nodes, its `reverbSend` included, and never the shared convolver.
- The reverb knob mapping (`sin(value · π/2)` onto `reverbSend.gain`) stays as it is.
- No `latencyHint` change: the `?latency=playback` experiment is not adopted.
- Since one convolver over the summed input gives the same result as one per track, the overall reverb level does not change.

## Precedents to reuse
- `fakeWebAudio.ts`: record convolvers in a `convolvers` list on `FakeAudioContext`, the way `crushers` and `allDelays` are recorded.
- `isHeard()` from `fakeWebAudio.ts`, for "a muted track sends nothing into the reverb". Use it the way `useGroovebox.spec.ts` checks crushers for mute and solo.
- Long-lived nodes in `Output` are built in `getOutput()`, the same as `master`, `compressor`, `makeup` and the analysers.
- Engine tests go in `src/__tests__/AudioEngine.spec.ts`, with a `describe` per behaviour and the same start/update setup as the existing blocks.

## Out of scope
- `?latency=playback` / `latencyHint`.
- A shared delay bus (needs a design decision on the tempo-synced per-track delay).
- Bypassing the bitcrusher and distortion at neutral settings, and dropping the distortion's `oversample = '2x'`.
- Decoding samples at the context's sample rate in `fetchSample`.
- After merging, done by hand: listen on Android with 8 tracks playing, then delete the local `test/android-glitch` branch, which holds `testFlags.ts`. Main has no test-flag code to remove.

## Steps

- [x] **1.** The fake records convolvers: `createConvolver()` returns a node with a `buffer` property and pushes it onto `FakeAudioContext.convolvers`. (check: a new test in `fakeWebAudio.spec.ts`; `npx vitest run src/__tests__/fakeWebAudio.spec.ts`)
- [x] **2.** One shared reverb in `AudioEngine`. `getOutput()` creates one convolver with the impulse and connects it to `master`. `TrackChannel` gets the convolver instead of `reverbImpulse`, drops its own convolver, and connects `reverbSend` to the shared one (still from `preReverbMix` in this step). `remove()` no longer touches the shared convolver. (check: new `describe('the shared reverb')` in `AudioEngine.spec.ts`: exactly one convolver with 1 track and with several; it connects to `master`; every channel's reverb send connects to it; after a track is removed it is still connected to `master` and the remaining tracks still feed it. Then `npm run check`)
- [x] **3.** Move the send after mute: `mute → reverbSend` instead of `preReverbMix → reverbSend`. Update the comments on `TrackChannel` ("from crusher to mute") and `remove()` (the shared reverb's tail rings out). (check: new tests in the same `describe`: a muted track's crusher cannot reach the shared convolver, and with solo on, a track that isn't soloed can't either, using `isHeard`-style reachability with the mute gain at 0; unmuting reconnects it. Then `npm run check`)
