# One tap back to a good starting groove

## Goal
At a party, anyone can get from a wrecked groove back to a boom bap groove that sounds good, by holding one button. Clear All becomes just as hard to press by accident. The groove is a built-in preset, set up so the presets ticket (boombap, house, techno, …) only has to add entries and a picker.

## Decisions
- "Good" is a fixed preset built into the code, not a groove saved by the host.
- A preset is data in `src/domain/presets.ts`: a name, a tempo, steps per track as text (`x` hit, `o` soft hit at velocity 0.6, `-` rest), and optional sound parameters per track. It matches tracks by **name**, because ids are random. `PRESETS` is a list, and the first entry is the starting groove.
- The one preset in this ticket, "Boom Bap", 90 BPM, swing 58 with swing division 16 on all tracks, everything else at the defaults:
  ```
  Kick       x------x--x-----
  Snare      ----x-------x---
  Close Hat  x-o-x-o-x-o-x---
  Open Hat   --------------x-
  Jazz       x---------------
  Bass       ----------------
  Track 7    ----------------
  Track 8    ----------------
  ```
- **Reset** replaces tempo, all steps and velocities, all sound parameters of every track, the compressor, and mutes with the preset. Anything the preset doesn't set goes to its default. Solo is cleared. The selected track and the **track ids** are kept, so `AudioEngine` doesn't rebuild its channels. Playback keeps running if it was playing and stays stopped if it was stopped, and the step position runs on.
- **Clear All** keeps what it does today (stop, empty groove) and now needs the hold too.
- **Hold to confirm**: hold for 1 second. While held, the backlight fills from bottom to top over that second. The action fires the moment the second is up, while the finger is still down. Letting go early, sliding off, `pointercancel` or lost capture means nothing happens, and the fill resets immediately. This is built once as a `hold` prop on `HardwareButton`, which then emits `hold` instead of the caller using `@click`.
- The Global transport grid gets four buttons in 2 columns: Stop, Play, Clear All, Reset. No layout change.

## Precedents to reuse
- `createGroovebox()` in `src/domain/create.ts` and the defaults from `toTrackParameters()` / `toCompression()` in `src/domain/sound-parameters.ts` build the full state. The preset only overrides on top of them.
- `resetAllTracks()` in `src/composables/useGroovebox.ts`, for how a function replaces the persisted state. Changes reach the engine through the existing `watch`, so the new function doesn't call the engine itself.
- Pointer handling as in `HardwareSequencerStep.vue`: `setPointerCapture`, and on `pointercancel` / `lostpointercapture` nothing changes. Gesture logic in our own code, as the double tap in `HardwareEncoder.vue` does.
- Tests: `useGroovebox.spec.ts` (with `fakeWebAudio.ts`), `HardwareButton.spec.ts`, `Global.spec.ts`. Fake timers for the hold.
- `GLOSSARY.md` for the new term "Preset".

## Out of scope
- Several presets (house, techno, …) and a picker to choose one: a separate presets ticket.
- A groove the host saves as the reset groove.
- Undo of Reset or Clear All.
- Hiding controls from guests.
- Any change to the layout beyond the fourth button in the existing grid.

## Steps

- [ ] **1.** Add `src/domain/presets.ts` with the `Preset` type, a parser that turns a step text into 16 steps (`x` → velocity 1, `o` → 0.6, `-` → off), and `PRESETS` holding "Boom Bap". Add "Preset" to `GLOSSARY.md`. (check: `pnpm test:unit --run presets`: the parser gives 16 steps with the correct `active`/`velocity`, rejects text that isn't 16 long or has other characters, and every track name in Boom Bap exists in `createGroovebox()`)
- [ ] **2.** Add a domain function `applyPreset(state, preset)` that returns new persisted state: the preset's tempo and steps, sound parameters as defaults plus the preset's overrides, the default compressor, mutes off, and the same track ids, track names, samples, choke groups and selected track. Tracks the preset doesn't name get empty steps and default sounds. (check: `pnpm test:unit --run presets`: a wrecked state, with other tempo, steps, sounds, compressor and mutes, becomes exactly Boom Bap, with the ids and selected track unchanged)
- [ ] **3.** Add `resetToStartingGroove()` to `useGroovebox`: applies `PRESETS[0]` via `applyPreset`, clears solo, and leaves playback alone. (check: `pnpm test:unit --run useGroovebox`: while playing it is still playing and the scheduler isn't stopped, while stopped it stays stopped, solo is empty, track ids are the same, the engine receives the new state, and the result is persisted under `groovebox`)
- [ ] **4.** Add a `hold` prop to `HardwareButton`: on pointerdown it captures the pointer and starts a 1-second timer plus the backlight fill, emits `hold` when the second is up, and does nothing on pointerup before 1 s, on `pointerleave`, `pointercancel` or `lostpointercapture`, resetting the fill. Without `hold` the button behaves as it does today. (check: `pnpm test:unit --run HardwareButton` with fake timers: emits after 1000 ms, not after 999 ms followed by pointerup, not on cancel or leave, only once per press, fill state on and off, existing tests stay green)
- [ ] **5.** In `Global.vue`, change Clear All to `hold` + `@hold="resetAllTracks()"`, and add a fourth button "Reset" with `hold` + `@hold="resetToStartingGroove()"`. (check: `pnpm test:unit --run Global`: a tap does nothing to either button, a 1-second hold calls the right function; then `pnpm check` is green; by hand on phone and tablet: wreck the groove, hold Reset while it plays, the boom bap groove comes in without a gap and sounds good)
