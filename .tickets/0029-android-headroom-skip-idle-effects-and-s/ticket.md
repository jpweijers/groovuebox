---
id: 29
title: "Android headroom: skip idle effects and stop per-frame allocations"
status: done
created: 2026-12-20
updated: 2026-12-20
---
After ticket 28 (one shared reverb), every track still runs a bitcrusher worklet and a 2x-oversampled distortion, even when they are at neutral settings and the track is silent. On the main thread, the mix waveform allocates new buffers every frame. Four cheap, low-risk changes:

1. **Skip the bitcrusher and distortion at neutral settings.** Each `TrackChannel` (`src/audio/TrackChannel.ts`) runs its own bitcrusher (`src/audio/Bitcrusher.ts`), which is JavaScript running sample by sample on the audio thread, plus a `WaveShaperNode`. When a track's bit depth and sample-rate reduction are neutral, and its distortion is 0, route the sound around them. Wire them back in once a setting leaves neutral, without clicks or a gap in a sounding hit.
2. **Return early in the bitcrusher when there is no input.** When no hit is connected, `inputs[0]` is an empty list, not missing, so the current guard misses it and the loop writes zeros frame by frame. Return `true` straight away: the browser already hands out zero-filled outputs.
3. **Oversample the distortion only when it is in use.** `this.distortion.oversample = '2x'` is set unconditionally. Set it only when distortion is above 0 (or drop it; the spec decides).
4. **Reuse the buffers in `AudioEngine.readMix()`.** It allocates two new `Float32Array`s of 8192 samples (`MEASURED_SAMPLES`) on every animation frame while the waveform is showing (`useMixWave`), about 4 MB/s of garbage at 60 fps. On Android, garbage-collection pauses can delay the scheduler's 25 ms `setInterval`, which looks only 100 ms ahead, so hits can come late. Allocate once and reuse. Check that callers (`addMix` in `mix-wave.ts`) don't keep a reference to the arrays between frames.

Test with `fakeWebAudio.ts`: at neutral settings a track's crusher and distortion are not in the path to `master`, and turning a setting away from neutral puts them back; the bitcrusher returns `true` without writing when its input is empty; `oversample` follows the distortion amount; `readMix()` returns the same arrays on consecutive calls.

Out of scope: `latencyHint: 'playback'` (makes pads respond later; keep in reserve), a shared delay bus (needs a design decision on the tempo-synced per-track delay), and decoding samples at the context's sample rate (sound quality only).

Afterwards, by hand: listen on Android with 8 tracks playing.
