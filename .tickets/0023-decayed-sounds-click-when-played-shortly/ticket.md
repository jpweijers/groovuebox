---
id: 23
title: Decayed sounds click when played shortly after each other
status: spec'd
created: 2026-12-19
updated: 2026-12-19
---
A track with a decay below the maximum clicks when the next hit on the same track (or in the same choke group) comes before the previous hit has decayed. Example: decay around 200 ms, 16th notes at 120 BPM (125 ms apart). Hits further apart than the decay, or with decay at the maximum, don't click.

Cause, in `Voice.release` (`src/audio/TrackChannel.ts:36-46`):
- `cancelScheduledValues(releaseStart)` removes the end of the decay ramp (`exponentialRampToValueAtTime` in `play`) that is still running. The browser then drops the whole ramp and holds the gain at the hit's velocity, so the previous hit jumps back up to full volume.
- `gain.value` is read when the hit is dispatched, up to 100 ms (the scheduler's lookahead) before `releaseStart`, and then set at `releaseStart`. That is also louder than the decayed level at that moment.
- It then fades from there to 0 in 5 ms: a jump up and a very short fade, which you hear as a click.

Suggested fix: give each voice a separate release gain node between its envelope gain and the bitcrusher. `release` only ramps that node from 1 to 0 between `releaseStart` and `stopTime`, and leaves the envelope alone: nothing is cancelled and no value is read. This works in every browser. `cancelAndHoldAtTime` would also work, but Firefox doesn't support it.

Test: with `fakeWebAudio.ts`, releasing a voice whose decay ramp is still running leaves the envelope's events in place and fades the release gain.

Out of scope (possible follow-up tickets from the same research): a release that ends in the past or right now cuts off hard (`stop`, `remove`, hits dispatched late); `remove` disconnects reverb and delay tails at once; mute/solo sets the gain without a fade; one convolver per track is heavy on phones.

Source: research on clicks in this session. Line numbers refer to commit `182071b`.
