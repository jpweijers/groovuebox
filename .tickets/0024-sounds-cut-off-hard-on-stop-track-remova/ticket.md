---
id: 24
title: Sounds cut off hard on stop, track removal and late hits
status: open
created: 2026-12-19
updated: 2026-12-19
---
`Voice.release(stopTime)` (`src/audio/TrackChannel.ts:36-46`) fades out over `RELEASE_SECONDS` (5 ms) before `stopTime`. When `stopTime` is now or already past, `releaseStart` is clamped to `currentTime` and the ramp to 0 ends at or before it: the sound stops dead, which clicks. That happens:
- On stop: `AudioEngine.stop` releases every voice at `currentTime`.
- When a channel is removed: `TrackChannel.remove` releases at `currentTime`. Tracks get new UUIDs (`src/domain/create.ts:23`), so this probably happens on every preset load.
- On hits dispatched late, after the main thread stalls for longer than the scheduler's 100 ms lookahead or while the tab is in the background: the previous voice on the track or choke group is released at a time already past.

`remove` also disconnects the whole effects chain at once, so reverb and delay tails are cut off mid-sound, which clicks too.

Suggested fix:
- In `release`, never fade over less than a minimum release: `stopTime = max(stopTime, currentTime + RELEASE_SECONDS)`. Consider raising `RELEASE_SECONDS` to about 10–15 ms; 5 ms is short for bass and long samples.
- In `remove`, fade the `mute` gain out first and disconnect the nodes (and stop the crusher) only once that fade is done. Decide in the spec whether tails ring out or get a short fade.

Test: with `fakeWebAudio.ts`, `release` at or before `currentTime` still ramps to 0 over the minimum release, and `remove` fades out before it disconnects.

Related: ticket 23 (decayed sounds click), which changes `release` as well. Do that one first, or together. Source: research on clicks in this session. Line numbers refer to commit `182071b`.
