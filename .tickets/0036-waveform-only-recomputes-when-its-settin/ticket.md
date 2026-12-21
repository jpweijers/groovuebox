---
id: 36
title: Waveform only recomputes when its settings change
status: done
created: 2026-12-21
updated: 2026-12-21
---
The track display's waveform (`useWaveform` → `computeWaveform` in `src/audio/waveform.ts`) is recomputed from the whole sample far more often than needed, and each run is expensive. On Android this blocks the main thread for longer than the scheduler's 100 ms lookahead, so hits come late or bunch up (see ticket 32's step 5 result: knob turns disturb the timing, and `main` behaves the same).

**Why it runs on every step.** `state` in `useGroovebox.ts` is `{ ...persistedState, ...runtimeState }`, a new object whenever `currentStep` changes. In `Parameters.vue`, `pages` reads `state.value.compression`, so `pages` and `page` are rebuilt on every step. The waveform's track getter reads `page.value.global`, so `bars` recomputes on every step. A probe test confirmed it: with the parameters page open and nothing touched, `computeWaveform` ran once per step during playback, plus once per change of volume, pitch, filter, decay, distortion, bit depth or sample-rate reduction.

**Why each run is expensive.** It walks every frame of the sample and allocates two `Float32Array`s as long as the sample. Measured on a Mac: about 0.5 ms for a 0.8 s hit, about 1.5 ms for 2.2 s, and 12–15 ms for the 24 s loops (several presets have loops of 15–24 s: boom-bap bass, neo-soul, jazz, dancehall, afro-house). That is about 8 MB of garbage per run for a 24 s loop. On a mid-range Android phone it is probably several times slower, eight times a second at 120 BPM.

**Fix.**
1. The waveform depends only on the sample and the seven settings it uses (`volume`, `pitch`, `decay`, `distortion`, `filter`, `bitDepth`, `sampleRateReduction`): an explicit `watch` on those, writing into a `shallowRef`, so playback can never trigger it.
2. Recompute at most once per animation frame while a knob turns (throttle), so the display keeps following the knob. A trailing debounce (about 100 ms) is the alternative if a frozen waveform while turning is acceptable.
3. If knob turns still cause late hits on the phone, make each run cheaper: downsample the sample once when it loads (for example to about 8 kHz mono, which loses filter detail above about 4 kHz in the picture), reuse the arrays, or compute in a Worker (latest request wins).

Decisions for the spec:
- Throttle per frame vs. debounce.
- Whether point 3 is part of this ticket or a follow-up after measuring on the phone.
- Whether to also stop `state` from changing on every step for its other readers (`Global.vue` and `Tracks.vue` also re-render per step), or leave that to ticket 34.

Test: first a test that shows the bug (fails now): mount `Parameters`, play through `useGroovebox` with fake timers, a `TickingFakeWorker` and an advancing `FakeAudioContext.current.currentTime`, wrap `computeWaveform` with `vi.mock`, and expect no calls while steps advance. Then: one call per settings change (or per frame while turning), and the bars still match the settings. By hand on Android: with a long loop selected, no late hits during playback, also while turning knobs.

Not in this ticket (separate findings from the same investigation): each drive change in `TrackChannel.ts` replaces the waveshaper curve and calls `route()`, which reconnects the chain even when drive stays on; and the AudioContext uses the default `latencyHint` ('interactive'), which leaves little headroom on Android with drive and crusher on.

## Result of step 3 (manual check on Android, 2026-12-21)
Checked by hand with `pnpm dev:device`, as reported by the owner. Not a pass of "no late or bunched hits":
- Playing without touching anything is better: about 56 fps, at most one frame over 50 ms per measurement window.
- Turning knobs during playback still slows playback badly, visually and in tempo: 41–46 fps, 14–19 frames over 50 ms per window (125–170 ms each on average), 0.9–2.3 s of script per window.
- Turning volume on a short sample stalls as well, so the waveform is not the main cost: one run for a short hit is about 0.5 ms on a Mac, at most once per frame.
- Conclusion: the waveform now recomputes only when the sample or a setting it uses changes, and at most once per frame. No follow-up to make its runs cheaper is needed. The stalls while turning knobs have another cause, followed up in ticket 38.
