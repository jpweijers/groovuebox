# Sync the displays with Bluetooth output latency

## Goal
On a Bluetooth speaker, the step light, the hit display and the mix display show a sound when you hear it, instead of 100-300 ms earlier. They adapt by themselves when a speaker connects or disconnects. What you hear doesn't change.

## Decisions
- **Source:** `AudioContext.outputLatency`, through one new getter on `AudioEngine`, in seconds. It is 0 before the first `start` and when the browser doesn't report it, and at most 1, so that a wrong value can't freeze the displays. It creates no `AudioContext`. `baseLatency` is not added: it is small.
- **Always on:** no threshold and no Bluetooth detection. On a built-in speaker the correction is simply small.
- **Step light, hits and tempo changes:** `scheduleVisual` adds the latency to its delay, so `onStep`, `onHit` and `onTempo` all follow. The latency is read for each callback when it is scheduled, so a change is corrected within a few steps. If the latency drops, one step may show out of order; the next one corrects it.
- **Hit display:** `useWaveform` needs no change, as it counts from the moment `onHit` runs.
- **Audio timing:** the times passed to the engine don't change.
- **Mix display:** measuring goes on as now, but the newest columns are held back until they are heard. `MixWave` keeps 1 second of columns more than the 2 seconds shown, and a pure function in `mix-wave.ts` picks the columns to show for a latency. The latency is read on every measurement. When it changes, the picture jumps once.
- **Stop:** the step light and hit display reset at once, as now, although the speaker plays on briefly. The mix display runs until everything, including the columns held back, is silent.

## Precedents to reuse
- `readMix` and `isRunning` in `AudioEngine`: safe before `start`, without creating a context.
- `scheduleVisual` for everything timed to the sound; no second timer mechanism.
- Pure calculations in `mix-wave.ts`, with only the Vue and timing side in `useMixWave`.
- Tests: `fakeWebAudio.ts` (add `outputLatency` to `FakeAudioContext`, default 0), and the fake timers and mocked clock in `SequenceScheduler.spec.ts`.

## Out of scope
- A manual "audio delay" setting. If the check in step 3 shows that the reported latency is wrong, that becomes a follow-up ticket.
- Reducing the latency itself, and `latencyHint`. Play, mutes and knob turns stay late on Bluetooth.
- Letting the step light run on after Stop.

## Steps

- [ ] **1.** Add the latency getter to `AudioEngine` and use it in `scheduleVisual`. Mention it in the architecture notes in `CLAUDE.md`. (check: tests that the getter gives 0 before `start` without creating a context, 0 when the browser doesn't report it, the reported value, and at most 1; that `onStep`, `onHit` and `onTempo` come later by the latency while the hit times sent to the engine stay the same; that a latency changed during playback applies to the next scheduled steps; that Stop drops the waiting callbacks. Then `pnpm check`)
- [ ] **2.** Hold back the mix display by the latency. (check: tests that a column shows only after the latency has passed; that at 0 the picture is the same as now; that 2 seconds are still shown at a latency of 1 second; that a changed latency applies on the next measurement; that after Stop measuring goes on until the held-back columns are silent too. Then `pnpm check`)
- [ ] **3.** Check by hand on the Android tablet with Chrome, with a kick on steps 1, 5, 9 and 13. On Bluetooth, the step light, hit display and mix display are on the beat. On the built-in speaker, nothing looks later than before. Connecting and disconnecting the speaker during playback corrects the displays within a few steps. (check: manual, record the result and the `outputLatency` reported in both cases, read through remote debugging, in the commit message)
