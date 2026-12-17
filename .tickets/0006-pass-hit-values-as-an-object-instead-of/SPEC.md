# Pass hit values as an object instead of loose arguments

## Goal

A hit travels from the scheduler through `AudioEngine.playSample` to `TrackChannel.play` as one object, so its values can no longer be swapped by argument order. The groovebox sounds and behaves exactly as before.

## Decisions

- Both `playSample` and `TrackChannel.play` take a single hit object.
- Each layer declares what it accepts:
  - `src/audio/TrackChannel.ts` exports `interface Hit` with `time`, `velocity`, `pitch` and `decay`.
  - `src/audio/AudioEngine.ts` exports `interface ScheduledHit extends Hit`, which adds `trackId` and `chokeGroup`.
  - `src/audio/SequenceScheduler.ts` imports `ScheduledHit` and drops its own copy.
- `playSample` passes the hit on whole: `channel.play(hit)`. `Hit` has no track id or choke group, so a channel still knows nothing about them.
- One new test for velocity, pitch and decay, written before the refactor. It passes on the old and the new code.

## Precedents to reuse

- `src/domain/track.interface.ts`: `Track extends TrackParameters`, for `ScheduledHit extends Hit`.
- `src/audio/AudioEngine.ts`: exports `AudibleState`, the input type of its own `update`. `updateCompressor({ context, compressor }: Output, ...)` destructures in the parameter list, as in `play({ time, velocity, pitch, decay }: Hit)`.
- `src/__tests__/useGroovebox.spec.ts`: "cuts off a ringing sample in the same choke group", for activating steps in a saved groovebox and checking `FakeAudioContext.current.sources`.

## Out of scope

- How hits are timed, sorted, choked or played.
- Changes to `src/__tests__/fakeWebAudio.ts`.
- A new file in `src/domain`.
- Renaming `SequencerScheduler` (ticket 10).

## Steps

- [ ] **1.** In `src/__tests__/useGroovebox.spec.ts`, under "while playing", add a test with two tracks that have an active first step. The first has velocity 0.5 and pitch 12: its source has playback rate 2 and feeds a gain of 0.5. The second has decay 500: its source stops 0.5 s after it starts. Two tracks, because `FakeParam` only remembers the last value and a short decay overwrites the velocity. It passes on the current code. (check: `pnpm test:unit --run src/__tests__/useGroovebox.spec.ts`)
- [ ] **2.** Export `Hit` from `src/audio/TrackChannel.ts` and let `play` take it. `playSample` keeps its arguments for now and calls `channel.play({ time, velocity, pitch, decay })`. (check: `grep -n "}: Hit)" src/audio/TrackChannel.ts && pnpm check`)
- [ ] **3.** Move `ScheduledHit` to `src/audio/AudioEngine.ts` as `ScheduledHit extends Hit`, let `playSample` take it and pass it to `channel.play(hit)`. The scheduler calls `audioEngine.playSample(hit)`. Update the mock in `src/__tests__/SequenceScheduler.spec.ts` to read `time` from the hit. (check: `grep -n "playSample(hit)" src/audio/SequenceScheduler.ts && grep -n "channel.play(hit)" src/audio/AudioEngine.ts && ! grep -n "interface ScheduledHit" src/audio/SequenceScheduler.ts && pnpm check && pnpm build`)
