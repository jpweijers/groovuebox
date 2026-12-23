# Envelope per track: attack, hold and decay

## Goal
Each track gets an ATTACK and a HOLD knob next to DECAY, together on a new ENV page. A hit rises to its velocity in ATTACK, stays there for HOLD, and then fades out in DECAY. The waveform on the display shows the same envelope. At the defaults, grooves sound as they do now.

## Decisions
- **Parameters** in `TRACK_PARAMETERS`, in milliseconds like `decay`:
  - `attack`: label `ATTACK`, 2 to 500, step 1, default 2. The minimum is today's fixed attack, which prevents clicks.
  - `hold`: label `HOLD`, 0 to 2000, step 1, default 0.
  - `decay` keeps its limits and default.
- **Timing:** the decay starts when the hold ends and lasts DECAY, at least 1 ms. Today DECAY counts from the start of the hit, so at the defaults a decaying hit ends 2 ms later than now. Accepted.
- **DECAY at its maximum still means the sample rings out in full.** HOLD then has no effect, because there is no fade to postpone.
- **Shape:** linear attack and exponential decay to 0.0001, as now. The level is pinned with `setValueAtTime` at the end of the hold: an exponential ramp starts at the previous event, so without it the hold would be part of the fade.
- **Cutting a hit off** (next hit, choke group, Stop) keeps using the separate release gain, also in the middle of an attack or a hold.
- **Per hit:** the scheduler reads `attack` and `hold` for every hit, like `decay`, so their setters in `TrackChannel` are `null`.
- **Pages:** ENV comes after Sound I and has ATTACK, HOLD, DECAY and one unused knob. DECAY leaves Sound I, which keeps PITCH, FILTER and DRIVE. There are then 8 page buttons, in one row: Mix, Sound I, ENV, Sound II, CRUSH, COMP I, COMP II, Timing.
- **Saves and presets:** no migration. `toTrackParameters` fills in the defaults. Presets don't change.

## Precedents to reuse
- `decay`, which already goes through `Hit`, the scheduler, `CurrentHit`, `useWaveform` and `waveform.ts`. The new values follow the same way.
- The shared `envelope` in `waveform.ts`, used by both the exact and the approximate run. `addFiltered` has its own loops for the attack and the decay, which need the hold in between.
- Tests: `fakeWebAudio.ts`, and the existing decay tests in `AudioEngine.spec.ts`, `SequenceScheduler.spec.ts`, `waveform.spec.ts`, `useWaveform.spec.ts` and `Parameters.spec.ts`.

## Out of scope
- Sustain level, release knob and note length.
- An envelope on the filter or the pitch.
- Looping samples.
- Changing presets to use the new knobs.

## Steps

- [ ] **1.** Add `attack` and `hold` to `TRACK_PARAMETERS` and `Hit`, pass them from the scheduler, and use them in `TrackChannel.play`. (check: tests that a hit reaches its velocity after ATTACK, is still at it when HOLD ends, and is silent and stopped DECAY later; at maximum DECAY there is no ramp down and no stop; a hit cut off during its attack or hold fades through the release gain; a save without the new parameters loads with the defaults. Then `pnpm check`)
- [ ] **2.** Make the display follow: `attack` and `hold` in `WaveformSettings`, `hitSeconds`, `CurrentHit` and `useWaveform`, in both the exact and the approximate waveform. Remove `ATTACK_SECONDS`. (check: tests that a long attack lowers the first bars; bars within the hold match the sample without decay; the approximate bars stay close to the exact ones with attack and hold set, also with a low filter cutoff; a hit stays lit until attack, hold and decay have passed; turning ATTACK or HOLD recomputes the bars. Then `pnpm check`)
- [ ] **3.** Add the ENV page and move DECAY to it, with 8 page buttons in the order from Decisions. (check: tests in `Parameters.spec.ts` for the labels on ENV and Sound I, the button order, and that turning ATTACK and HOLD stores the values. Then `pnpm check`)
- [ ] **4.** Check by hand on a phone and a tablet: the 8 buttons are readable and easy to tap, also in landscape; a long attack fades in and HOLD is audible on a bass and a chord; nothing clicks while the knobs turn during playback. (check: manual, record the result in the commit message)
