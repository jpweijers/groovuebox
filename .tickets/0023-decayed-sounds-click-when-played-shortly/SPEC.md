# Decayed sounds click when played shortly after each other

## Goal
A hit that's still decaying fades out smoothly when the next hit on the same track, or in the same choke group, cuts it off. Today `Voice.release` cancels the decay ramp and holds the gain at a value it read too early, so the gain jumps back up and then drops in 5 ms, which clicks. After the fix, each voice gets its own release gain node between its envelope gain and the bitcrusher, and `release` fades only that node, from 1 to 0 between `releaseStart` and `stopTime`. The envelope is left alone: nothing is cancelled and no `.value` is read.

## Decisions
- Chain per voice: `source → envelope gain → release gain → bitcrusher`. The envelope (attack, velocity, decay ramp) stays as it is now.
- `Voice.release(stopTime)`: `releaseStart = max(currentTime, stopTime - RELEASE_SECONDS)`, then on the release gain `setValueAtTime(1, releaseStart)` → `linearRampToValueAtTime(0, stopTime)`, then `source.stop(stopTime)`. No `cancelScheduledValues` and no reading `gain.value`.
- No `cancelAndHoldAtTime`, because Firefox doesn't support it.
- `RELEASE_SECONDS` stays at 5 ms.
- The tests go in `AudioEngine.spec.ts` only, covering the same track and a choke group. There is no `TrackChannel.spec.ts`.
- `FakeParam` gets an `events` list so tests can see what is scheduled. `.value` keeps working as it does now.

## Precedents to reuse
- The `changing a sample` block in `src/__tests__/AudioEngine.spec.ts`: `vi.resetModules()`, import `audioEngine`, `update` with `createGroovebox()`, `await start()`, then call `audioEngine.playSample({ trackId, chokeGroup, time, velocity, pitch, decay })` directly at chosen times.
- Find nodes the way existing tests do: `FakeAudioContext.current.sources`, then `source.outputs[0]` (envelope gain) and `envelope.outputs[0]` (release gain), as in `useGroovebox.spec.ts` "plays a hit with its velocity, pitch and decay".
- `FakeParam` in `src/__tests__/fakeWebAudio.ts`: extend it rather than adding a new fake.

## Out of scope
- A release that ends in the past or right now still cuts off hard (`stop`, `remove`, hits dispatched late). That's ticket 24.
- `remove` disconnecting reverb and delay tails at once.
- Mute and solo setting the gain without a fade. That's ticket 25.
- One convolver per track being heavy on phones.
- Changing the release length.

## Steps

- [x] **1.** `FakeParam` records an `events` list of `{ method, value, time }` for `setValueAtTime`, `setTargetAtTime`, `linearRampToValueAtTime` and `exponentialRampToValueAtTime`, and `cancelScheduledValues(t)` removes the events with `time >= t`, as a browser does. `.value` behaves as before. (check: `npm run check` passes with no existing test changed)
- [x] **2.** Give each voice a release gain node between its envelope and the bitcrusher, and change `Voice.release` to fade only that node. Test first in a new `describe('releasing a decaying hit')` in `AudioEngine.spec.ts`: kick at `t=1` with `decay: 200`, the next kick at `t=1.125`. The first voice's envelope still holds `exponentialRampToValueAtTime(0.0001, 1.2)`, its release gain has `setValueAtTime(1, 1.12)` then `linearRampToValueAtTime(0, 1.125)`, and its source has `stoppedAt === 1.125`. (check: `npx vitest run src/__tests__/AudioEngine.spec.ts` fails before the change and passes after; `npm run check` passes)
- [x] **3.** Add the choke-group case to the same `describe`: open hat at `t=1` with `decay: 200`, closed hat in the same choke group at `t=1.125`. Same checks on the open hat's envelope, release gain and `stoppedAt`. (check: `npx vitest run src/__tests__/AudioEngine.spec.ts` passes; `npm run check` passes)
