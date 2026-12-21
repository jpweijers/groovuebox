---
id: 37
title: Drive and crusher don't break playback on Android
status: open
created: 2026-12-21
updated: 2026-12-21
---
On Android, turning on drive and the bitcrusher disturbs playback badly (ticket 32's step 5 result; `main` behaves the same). Ticket 36 handles the main-thread cost of the waveform, which these knobs also trigger. This ticket is about the audio side.

**1. Each drive change rebuilds part of the chain.** In `TrackChannel.ts` (the `distortion` setter), every new value:
- replaces the waveshaper's curve with a fresh `createDistortionCurve(value)`. Setting `curve` while the node is playing may make the audio thread output silence for a block (the browser locks the node while the curve is replaced);
- calls `route()` every time, even when drive stays on, which disconnects and reconnects input → crusher → drive → filter. The signal path is briefly cut on every knob move.

A turning knob sends a change on every pointer move, so these gaps repeat while turning. The crusher already avoids the rerouting: `routeCrusher()` only calls `route()` when crushing switches on or off.

Fix: reroute only when `distorting` flips, as for the crusher. For the curve: throttle replacements, or keep one fixed curve and set drive with a gain in front of it (and a matching gain behind it, as today's curve normalizes), so a knob move is just a glide. The fixed-curve option must still sound like today's `createDistortionCurve`, which also blends dry and distorted by `amount`, and `computeWaveform` (`src/audio/waveform.ts`) uses the same curve to draw the waveform, so both have to stay in line.

**2. Little audio headroom on Android.** The AudioContext is created in `AudioEngine.ts` without a `latencyHint`, so it uses 'interactive': small buffers. Per track, drive is a waveshaper with 2× oversampling and the crusher is JavaScript in an AudioWorklet, run for every sample. On top come one shared convolver with a 2 s stereo impulse and two analysers of 8192 samples. Once the audio thread can't keep up, you get crackles and dropouts.

Hits are scheduled ahead, so a larger buffer only delays direct actions, such as the first hit after Play. Try `latencyHint: 'playback'` (or a number such as 0.05) on the phone and compare.

Decisions for the spec:
- Throttled curve vs. fixed curve with gains.
- Whether to change `latencyHint` for every device or only where it helps (and how to tell), after measuring on Android.
- Whether the oversampling stays at '2x'.

Test: a drive change while drive is on doesn't disconnect anything (FakeNode's `everConnected`/`outputs` in `fakeWebAudio.ts`); switching drive off and on still reroutes; the waveform for a given drive amount stays the same. By hand on Android: with drive and crusher on for several tracks, steady playback without crackles, also while turning the drive knob; and Play still feels quick with the new `latencyHint`.
