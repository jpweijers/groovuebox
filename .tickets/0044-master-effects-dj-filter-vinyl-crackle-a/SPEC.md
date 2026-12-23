# Master effects: DJ filter, vinyl crackle and tape wobble

## Goal
Three effects on the whole mix, each with one knob: DJ FILTER, CRACKLE and WOBBLE. They are saved with the groove and presets can set them. At neutral they are bypassed, so existing grooves sound the same and cost no extra audio work.

## Decisions
- **State:** a new group `master` in `PersistedState`, next to `compression`. `MASTER_PARAMETERS` in `sound-parameters.ts` defines it and `toMaster` completes it, like `toCompression`:
  - `djFilter`: label `DJ FILTER`, -1 to 1, step 0.01, default 0.
  - `crackle`: label `CRACKLE`, 0 to 1, step 0.01, default 0.
  - `wobble`: label `WOBBLE`, 0 to 1, step 0.01, default 0.
- **Saves:** `master` is optional when reading, and must be an object if it's there. Existing saves get the defaults and stay valid.
- **Presets:** an optional `master`, like `compression`. Loading a preset without it, and both resets, set the effects to what the preset or the defaults say.
- **Order:** tracks and reverb → wobble → crackle joins → DJ filter → compressor. So the wobble bends the music, the DJ filter also filters the crackle, and the compressor makes the crackle move with the beat. The "before" analyser moves to the compressor's input, so the mix display shows the effects.
- **DJ filter:** a lowpass and a highpass in series, each at its open end on the other's side of the middle. Not one filter that changes type, which would click when the knob crosses the middle. Cutoffs run logarithmically: lowpass 20 kHz down to 100 Hz, highpass 20 Hz up to 5 kHz, limited to half the sample rate.
- **Crackle:** generated in code, like the reverb impulse, so there is no download. A pure function in `src/audio/crackle.ts` makes 8 seconds of mono noise with random pops, with its random source passed in for the tests. It is made once, when the crackle is first needed. It loops through a gain; pops near the end carry on at the start, so the loop has no seam.
- **Crackle only sounds during playback:** it starts with Play and fades out shortly on Stop. Turning the knob up during playback starts it, and back to 0 stops it. Solo and mute don't affect it: it belongs to the record, not to a track.
- **Wobble:** a delay line whose time is moved by two oscillators: a slow one (about 0.5 Hz, at most about 1% pitch change) and a faster, much smaller one (about 6 Hz). The base delay and both depths scale with the knob, so at 0 the delay is 0 ms, and at full it stays under 10 ms. The delay isn't compensated in the visuals.
- **Bypass:** the filter and the wobble are wired out at neutral. They are wired in while still neutral and then glide to their value. On the way back they are wired out only after the glide has settled, and turning the knob up again cancels that.
- **Page:** COMP II becomes MASTER, a global page with DJ FILTER, CRACKLE, WOBBLE and RELEASE. COMP I becomes COMP. It stays at the 8 buttons of ticket 43. MASTER shows the same curve and mix wave as COMP.
- **Glossary:** add "Master effect" to `GLOSSARY.md`, and add `master` to the architecture notes where they describe the compressor.

## Precedents to reuse
- `compression` through state, saves, presets, `setCompressionParameter` and `appliedCompression`.
- `glide` for every value change.
- `route()` and `skipDelayAfterTail` in `TrackChannel`, for wiring effects in and out and waiting before a bypass.
- `createReverbImpulse` for generating a buffer.
- Tests: `fakeWebAudio.ts` and the `describe('skipping the …')` blocks in `AudioEngine.spec.ts`.

## Out of scope
- Saturation on the mix and a sidechain pump.
- Recorded crackle samples.
- Separate knobs for hiss, pops, wobble speed or filter resonance.
- Making the visuals wait for the wobble's delay.

## Steps

- [x] **1.** Add the `master` group with `djFilter` through state, saves, presets and `useGroovebox`, build the DJ filter with its bypass in `AudioEngine`, and add the MASTER page with DJ FILTER and RELEASE. Update the glossary and the architecture notes. (check: tests that a save without `master` keeps its groove and gets the defaults, and one where it isn't an object is rejected; a preset sets it and a preset without it resets it; left moves only the lowpass and right only the highpass; at 0 the mix doesn't pass the filters, and they are wired out only after the glide; the "before" analyser measures after the filter; the page names, order and labels. Then `pnpm check`)
- [x] **2.** Add CRACKLE. (check: tests that the generated loop has the right length, stays within -1 to 1 and contains pops; the crackle plays only during playback with the knob above 0; Stop fades it out; Play again starts it once, not twice; a Play that is stopped before it was ready starts none; it reaches the compressor through the DJ filter; solo leaves it on. Then `pnpm check`)
- [x] **3.** Add WOBBLE. (check: tests that at 0 the mix doesn't pass the delay; the base delay stays larger than both depths together, so the delay time never goes below 0; at full it stays under 10 ms; back at 0 it is wired out only after the glide, and turning it up in between cancels that; the crackle doesn't pass it. Then `pnpm check`)
- [x] **4.** Set `crackle` in the trip-hop and boom bap presets, at a modest starting level. (check: a test that loading each preset turns the crackle on, and that loading house turns it off. Then `pnpm check`)
- [x] **5.** Check by hand, on headphones and on an Android device with 8 tracks playing: the crackle sounds like vinyl and its loop isn't noticeable; the DJ filter sweeps through the middle without clicks; the wobble switches in and out without clicks; there are no dropouts with all three on. Tune the levels, cutoffs and depths by ear. (check: manual, record the result in the commit message)
