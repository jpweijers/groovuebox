# Skip the delay while it is idle

## Goal
Every track runs a `DelayNode` with a 4-second buffer and its feedback loop all the time, even though the delay send defaults to 0. Keep that loop disconnected while a track's delay isn't in use, and disconnect it again once the send is back at 0 and the echoes have died away. What you hear does not change: no echo tail is ever cut off.

## Decisions
- **Skipped means the loop is broken:** `delaySend → delay`, `delay → preReverbMix`, `delay → delayFeedback` and `delayFeedback → delay` are all disconnected. `panner → delaySend` stays. Breaking the loop is what saves the work: a connected loop keeps being processed even when it only carries silence.
- **A new channel starts with the delay skipped.** It is wired in when the send goes above 0.
- **When the send goes back to 0, the delay stays connected until its tail has fallen below -60 dB, with no cap.** The wait is `(3 / −log10(feedback) + 1) × delay time`, plus a small margin for the send's glide. With feedback 0 the wait is one delay time.
- **The wait starts again from now if feedback, delay division or tempo change while it runs.** That errs on the long side, so it never cuts a tail.
- **Turning the send up during the wait cancels it, and the delay stays connected.** `remove()` clears a pending wait.
- The tail time is a pure, exported function (`delayTailSeconds(feedback, delaySeconds)`), so it can be tested on its own.
- **The filter is left alone,** always on the path. The ticket's item 2 is dropped.

## Precedents to reuse
- Ticket 29's skipping in `TrackChannel`: the setters call a wiring helper, which fully disconnects the nodes involved and connects them again.
- Tests in `AudioEngine.spec.ts` like `describe('skipping the distortion')`: `openKick` with `change`/`hit`, and `reaches`.
- Fake timers (`vi.useFakeTimers`), as in `SequenceScheduler.spec.ts`, for the wait.

## Out of scope
- Skipping the filter at 20 kHz.
- A shared delay bus, `latencyHint`.
- Skipping the delay of a muted track.
- After merging, by hand: listen on Android with 8 tracks playing, including a long tail at high feedback.

## Steps

- [x] **1.** The delay starts skipped and is wired in once the send goes above 0. It then stays connected for now. (check: new `describe('skipping the delay')` in `AudioEngine.spec.ts`: at send 0 a hit's source doesn't reach the delay but does reach `master`; with a send above 0 it reaches the delay, the delay reaches `master`, and the feedback loop is closed; turning the send back to 0 leaves it connected. Then `pnpm run check`)
- [x] **2.** `delayTailSeconds(feedback, delaySeconds)` in `TrackChannel.ts`. (check: unit tests: 0.35 at 0.25 s ≈ 1.9 s; 0.95 is longer than 0.8 at the same delay time; feedback 0 gives one delay time. Then `pnpm run check`)
- [x] **3.** Send back at 0: the delay stays connected for `delayTailSeconds` plus the margin, then is skipped. The wait starts again when feedback, division or tempo change; turning the send up cancels it; `remove()` clears it. (check: new tests in `describe('skipping the delay')` with fake timers: still connected just before the wait ends, skipped just after; raising feedback during the wait keeps it connected past the old end; turning the send up during the wait keeps it connected; no timer is left pending after the track is removed. Then `pnpm run check`)
