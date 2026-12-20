---
id: 28
title: "Audio glitches on Android: share one reverb across all tracks"
status: done
created: 2026-12-20
updated: 2026-12-20
---
On Android the sound glitches (crackles, dropouts) while playing. The audio thread can't finish its work in time. A test build with the per-track reverb switched off (`?reverb=off`, branch `test/android-glitch`) made it clearly better, which confirms the reverb as the main cost.

Cause: every `TrackChannel` (`src/audio/TrackChannel.ts`) builds its own `ConvolverNode` with the 2-second stereo impulse, so 8 tracks run 8 convolvers. They never go idle: the bitcrusher worklet (`src/audio/Bitcrusher.ts`) always returns `true` and always outputs samples, even zeros, so everything behind it keeps processing even when a track is silent or muted.

Fix: one shared reverb in `AudioEngine`, fed by every track as a send bus, next to the master.
- Each channel keeps its `reverbSend` gain, so the per-track reverb knob still sets how much of that track goes into the reverb. It feeds the shared convolver instead of its own.
- Mute and solo must still silence a track's reverb tail as well as its dry sound. Today the reverb sits before the `mute` gain. With a shared reverb, the send has to come after mute, or mute has to cover the send too. The wet sound that is already in the shared reverb rings out, which is acceptable.
- `TrackChannel.remove()` disconnects only its own send, never the shared reverb.
- The shared reverb's output goes into `master`, so it is still compressed and measured like the rest of the mix.

Test: with `fakeWebAudio.ts`, the engine creates exactly one convolver no matter how many tracks there are. Each channel connects its reverb send to that convolver. A muted track sends nothing into the reverb. Removing a track leaves the shared reverb connected.

Out of scope, possible follow-ups if Android still has too little headroom:
- A shared delay bus. The delay is tempo-synced per track, so this needs a design decision.
- Bypass the bitcrusher and distortion when they are at neutral settings, and drop the distortion's `oversample = '2x'`.
- Decode samples at the context's sample rate instead of a fixed 44.1 kHz (`fetchSample` in `AudioEngine.ts`), so they aren't resampled twice. This only affects sound quality, not glitching.

Once this is done, remove the test flags (`src/audio/testFlags.ts`) and delete the `test/android-glitch` branch. They were never merged.

Source: Android diagnosis in this session. Line numbers refer to commit `8e3e23e`.
