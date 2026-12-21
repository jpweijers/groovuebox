---
id: 32
title: Scheduler timer that UI work can't delay
status: done
created: 2026-12-20
updated: 2026-12-21
---
`SequenceScheduler` (`src/audio/SequenceScheduler.ts`) runs `schedule()` from a `setInterval` of 25 ms (`SCHEDULER_INTERVAL_MS`) on the main thread and schedules hits up to 100 ms ahead (`AUDIO_LOOKAHEAD_SECONDS`). Any main-thread stall longer than about 100 ms — rendering, garbage collection, a slow frame on Android — makes hits late or squeezes them together. Browsers also throttle main-thread timers in some situations.

Fix: drive the scheduler's tick from a timer that main-thread work can't delay, for example a dedicated Worker that posts a message every 25 ms (the classic "metronome worker"). The scheduling itself stays on the main thread, since it needs the `AudioContext`; only the tick moves. The repo already bundles a worker-style module: `Bitcrusher.ts?worker&url` in `AudioEngine.ts`.

Decisions for the spec:
- Worker tick vs. other options (raising the lookahead, which makes edits and mute respond later).
- What happens to the visual step timers (`visualTimers`, `setTimeout` per step): they only drive the UI and can stay on the main thread.
- How to test it with jsdom, which has no Worker: inject the tick source into `SequenceScheduler`, so `SequenceScheduler.spec.ts` can drive it with a fake, as it does now with fake timers.

Test: the scheduler schedules from the injected tick, starts and stops it with `start()`/`stop()`, and existing `SequenceScheduler.spec.ts` tests keep passing. By hand on Android: no late hits while switching pages and turning knobs during playback.

## Result of step 5 (manual check on Android, 2026-12-21)
Checked by hand with `pnpm dev:device`, as reported by the owner. Not a pass of "no late or squeezed hits":
- Turning knobs during playback still disturbs the timing.
- Turning on drive and the bitcrusher disturbs playback badly.
- `main`, without this ticket, behaves the same, so the Worker tick neither fixes nor worsens it.
- Conclusion: the Worker tick is kept (it guards against throttled main-thread timers), but the Android problem has another cause. Likely suspects: main-thread work per knob turn longer than the 100 ms lookahead, and the audio load of drive and bitcrusher. To be followed up separately (see tickets 34 and 35).
