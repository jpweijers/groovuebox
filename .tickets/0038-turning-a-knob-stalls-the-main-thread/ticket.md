---
id: 38
title: Turning a knob stalls the main thread
status: done
created: 2026-12-21
updated: 2026-12-21
---
On Android, turning a knob blocks the main thread long enough that hits come late or bunch up, and the tempo sounds like it drops. This happens with short samples too, so it is not the waveform (ticket 36 limits that to one recompute per frame, about 0.5 ms on a Mac for a short hit).

**Measured on the phone (ticket 36, step 3).** Each measurement window, playing without touching anything: about 56 fps, at most one frame over 50 ms. Turning knobs: 41–46 fps, 14–19 frames over 50 ms, averaging 125–170 ms each, with 0.9–2.3 s of script per window. A stall over 100 ms is longer than the scheduler's lookahead (`AUDIO_LOOKAHEAD_SECONDS`). The tick comes from a Worker, but `SequenceScheduler.schedule()` runs on the main thread and doesn't skip steps, so it catches up late afterwards.

**What one knob event does.** `HardwareEncoder.vue` emits `update:modelValue` on every `pointermove`, which on Android is 60–120 times a second or more. Each one:
1. **Syncs the engine, without batching.** The watch in `useGroovebox.ts` on tempo, compression, all tracks and solos is `deep: true, flush: 'sync'`. Every event walks the whole state, every step of every track included, and calls `audioEngine.update`, which runs `TrackChannel.update` for every track.
2. **Saves the whole state.** `useStorage('groovebox', …)` serializes the full persisted state to JSON and writes it to `localStorage`, which is synchronous.
3. **Re-renders most of the screen.** `state` is `{ ...persistedState, ...runtimeState }`, a new object on every change, so `Parameters.vue` rebuilds `pages`/`page`, and `Global.vue` and `Tracks.vue` re-render.
4. **Recomputes the waveform**, throttled to one per frame (ticket 36).
For distortion, the engine also builds a new curve and reconnects the chain (`route()`). That is ticket 37's finding, left out here.

None of these is confirmed as the main cost. **First step: profile.** On the phone via `chrome://inspect`, record a Performance trace while turning the volume knob on a short sample for about 5 s, and read the Bottom-Up tab: `stringify`/`setItem` (storage), `traverse`/`update` (engine watch), or Vue patch/render (re-render).

**Possible fixes, depending on the profile:**
- Engine sync: watch only what changed (per track and per setting), or flush once per frame instead of `sync`. Hits read settings at scheduling time, so a change up to one frame late is fine.
- Storage: write at most once per interval (for example a trailing debounce of a few hundred ms, plus a write on `pagehide`/`visibilitychange`), instead of on every change.
- Knob: coalesce `pointermove` to one emit per animation frame.
- Re-render: stop `state` from being a new object per change, so components read only what they use. This overlaps with ticket 34 and the `state` refactor ticket 36 left for later.

Decisions for the spec:
- Which fixes are in, based on the profile.
- Whether coalescing in the knob is enough on its own, or the engine sync and storage also need fixing.
- Whether the `state` refactor is part of this ticket.

Test: per fix, a test that counts the expensive call (engine `update`, `localStorage.setItem`, or renders) for a burst of knob events within one frame, and expects at most one (fails now). By hand on Android: with the profile showing the main cost gone, turning knobs for 30 s on the Sound I and CRUSH pages during playback, no late or bunched hits, and the frame numbers close to playing without touching anything.

Not in this ticket: the waveform recompute (ticket 36); the drive change replacing the curve and calling `route()`, and the AudioContext's `latencyHint` (ticket 37).

## Result of step 5 (manual check on Android, 2026-12-21)
Checked by hand with `pnpm dev:device` on the tablet, as reported by the owner. Not a pass of "no late or bunched hits", but better: less lag when turning knobs, not perfect.

The tablet's frame numbers can't tell the versions apart. The same `main` code measured 44–50 fps playing untouched in one run, and about 24 fps (median frame 33.3 ms, 34–46 frames over 50 ms per window) in later runs, also from the main checkout, with the same URL, settings and USB power. Measured untouched at about 24 fps: the branch, each of its step commits, and `main` from the worktree. The branch while turning: 13–23 fps, 49–58 frames over 50 ms, 2.3–3.3 s of script per window.

**Benchmark instead.** Headless Chrome on a Mac with the CPU slowed down 6×, production builds of `main` (`f0442d3`) and the branch (`fcc8a66`), a fresh profile per run, the default Boom Bap groovebox playing: 10 s untouched, then 10 s turning PITCH on Sound I with pointer moves at 120 a second. 5 runs per version, alternating order. Per second, mean (range):

| | main, untouched | branch, untouched | main, turning | branch, turning |
|---|---|---|---|---|
| fps | 60 | 60 | 60 | 60 |
| script | 1.1 ms | 1.1 ms | 49 ms (48–50) | 33 ms (31–38) |
| layout + style | 6.6 ms | 7.1 ms | 70 ms | 66 ms |
| all main-thread tasks | 34 ms | 34 ms | 420 ms | 372 ms |
| `localStorage` writes | 0 | 0 | 23 | 0 |
| pointer moves received | 0 | 0 | 81 | 66 |

No long tasks in any run: the Mac doesn't reproduce the stalls, so these numbers compare the versions, not the tablet's frame rate.

- Playing untouched costs the same on both. The tablet's slow untouched runs come from the tablet, not the code.
- Turning, the branch has a third less script, no `localStorage` writes, and about 11% less main-thread work. Per pointer move, script goes from 0.61 to 0.51 ms. Chrome delivered fewer moves to the branch (66 against 81 a second), unexplained.
- Script is only about 12% of the main-thread work while turning. About 300 ms a second is neither script nor layout and style: most likely paint, compositing or input handling, which this ticket didn't touch.
- Conclusion: the three fixes help and cost nothing while playing, but don't remove the lag. Follow-up: profile the rendering while turning (a trace split by event type, in the same benchmark setup) before choosing between the `state` refactor, a narrower engine watch, or cheaper painting of the knobs and display.
