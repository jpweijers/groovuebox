---
id: 30
title: Skip the delay and the filter while they are idle
status: spec'd
created: 2026-12-20
updated: 2026-12-20
---
Follow-up to ticket 29, same pattern: skip per-track effects that are at neutral, so they cost nothing on the audio thread.

1. **Delay, skipped while its send is at 0.** `delay` defaults to 0, yet every `TrackChannel` (`src/audio/TrackChannel.ts`) runs a `DelayNode` (4 s buffer) and its `delayFeedback` loop all the time. Disconnect it while the send is at 0. The catch: the echo tail must not be cut off. When the send goes to 0 the delay has to stay connected until its tail has died away; with feedback up to 0.95 (`TRACK_PARAMETERS.delayFeedback.max`) that can take many seconds. Options for the spec: a timer worked out from feedback and delay time (time until the tail falls below e.g. -60 dB), or a fixed generous timeout. Turning the send up again before the timer fires must cancel it. `remove()` must clear a pending timer.
2. **Filter, skipped at 20 kHz** (`TRACK_PARAMETERS.filter.default` and max). Wire `… → volume` around the `BiquadFilterNode` while it is at its maximum, like the distortion at drive 0. Note the filter's value is clamped to `sampleRate / 2`, so "at maximum" means the parameter value, not the clamped frequency. At maximum the lowpass is not quite transparent, which makes this a decision for the spec: is the tiny change in sound when it switches acceptable?

Reuse ticket 29's `route()` helper in `TrackChannel` and its tests (`describe('skipping the distortion')` / `('skipping the bitcrusher')` in `AudioEngine.spec.ts`, `openKick`, `reaches`). Tests that use a track's filter as "the track" (`useGroovebox.spec.ts`, `the shared reverb`) need another per-track handle once the filter can be skipped.

Test: with send 0 a hit doesn't pass the delay; with a send it does; back at 0 the delay stays connected until its tail has rung out and is then skipped; turning it up in between keeps it. At 20 kHz a hit doesn't pass the filter; below it does.

Afterwards, by hand: listen on Android with 8 tracks playing.
