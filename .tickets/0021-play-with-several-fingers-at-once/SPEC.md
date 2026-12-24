# Play with several fingers at once

## Goal
Several fingers, from one or more people, can operate the panel at the same time. Each finger controls only its own control. A second finger on a control that is already held is ignored, and no finger cancels another finger's gesture or takes over its pointer capture.

## Decisions
- **Combinations that must work**:
  1. Two knobs turned at the same time, each with its own value.
  2. One knob turned while another finger taps steps (toggle and velocity drag).
  3. Holding a knob while another finger taps Play/Stop, a track button or a hold button (Clear All / Reset). The knob keeps its capture and its value.
  4. Two fingers on the same knob or step: the second finger is ignored until the first lets go.
  5. Two fingers on the same normal or hold button: the button stays `pressed` until the last finger lets go. A second finger on a hold button doesn't restart the hold and doesn't cancel it. The performance buttons (`momentary`) keep their own rule from ticket 47: a second finger is ignored, and the button releases when the first lets go.
  6. One or more performance buttons (FILL, REPEAT, THROW, TAPE) held while other fingers turn a knob, tap steps or tap buttons. Each performance button stays on until its own finger lets go.
- **A gesture stays on the track where it started.** Selecting another track while a knob or step is held doesn't move the gesture to that track: the knob, a double-tap reset, the step's toggle and its velocity all still change the first track. After letting go, the control shows the selected track's value again, and the next gesture starts from that value. Knobs for the whole mix (tempo, COMP, MASTER) are not affected.
  - The generic controls don't know about tracks. They emit `grab` when a gesture starts, and `Parameters.vue` and `Sequencer.vue` remember the selected track's position (its index) at that moment. Not its id: Clear All gives every track a new one, and a held knob or step must keep working after it.
- **Taps by a second finger:** step 1 showed that a second finger gets no `click`. So a normal `HardwareButton` emits `tap`, and Play, Stop, the track buttons, Mute, Solo, the preset arrows and the page buttons listen to `@tap` instead of `@click`.
  - `tap` comes on `pointerup`, if that finger also came down on the button (main mouse button only) and lifts inside its bounds. Sliding off, `pointercancel` and a lost capture give no `tap`. The bounds are checked, because a touch stays captured and sends no `pointerleave`.
  - With two fingers on one button, only the first can tap, so Mute doesn't toggle twice.
  - A `click` gives a `tap` only if its `detail` is 0 (keyboard, or `click()` from code). Other clicks follow a `pointerup` that already acted.
  - Hold and `momentary` buttons never emit `tap`. The fullscreen button keeps using `click`.
- **Swiping across steps** to switch on several at once: not added.
- **Parameter locks** (hold a step, turn a knob): not added. Holding a step while turning a knob just does both separately.
- **OS gestures**: a web page can't block iPadOS's four- and five-finger gestures. The README's Party mode gets a note telling you to turn them off in Settings.
- **Device check**: iPhone 13 (Safari) and an Android device (Chrome), two to three fingers. iPad is not checked.

## Precedents to reuse
- One `pointerId` per control, with `@pointercancel`/`@lostpointercapture` → `cancelDrag`: `src/components/Hardware/HardwareEncoder.vue` and `HardwareSequencerStep.vue`. The fix is a guard in `startDrag` (`if (pointerId !== null) return`), not a new structure.
- Pointer tests: the local `pointer()` helper and the mocked `setPointerCapture`/`hasPointerCapture`/`releasePointerCapture` in `src/__tests__/HardwareEncoder.spec.ts`, `HardwareSequencerStep.spec.ts`, `HardwareButton.spec.ts` and `Global.spec.ts`. Each helper gets an optional `pointerId` argument (default `1`), so existing tests stay unchanged. Where a helper already takes a `pointerId` (the options of `HardwareEncoder.spec.ts` and `HardwareSequencerStep.spec.ts`, `send` in the momentary tests), use that. The existing "ignores a second finger" tests of the knob and step never send a second `pointerdown`, so they don't cover the guard.
- Ignoring a second finger: `pressMomentary` in `src/components/Hardware/HardwareButton.vue`.
- Hold tests with fake timers: `src/__tests__/HardwareButton.spec.ts`.
- README: the numbered list under `## Party mode`.

## Out of scope
- Swiping across steps to switch on several at once.
- Parameter locks.
- Different behavior per `pointerType`.
- iPad device check.
- Changing how the performance buttons work.

## Steps

Every step also ends with a green `pnpm check` (100% coverage and the fallow audit included).

- [x] **1.** Try second-finger taps with the current code, before building anything: `pnpm dev:device`, hold a knob with one finger and tap Play, Stop, a track button, Mute and a page button with another. Do the same while holding FILL. (check: the result is recorded in the ticket. Outcome: other knobs, performance buttons and steps work; page buttons, Play, Stop, preset arrows and track buttons do nothing. Step 5 solves that)
- [x] **2.** Knob: a `pointerdown` while another `pointerId` is active is ignored (no new capture, no change to the start position or value). The first finger keeps working; after it lets go, a new finger can start. (check: `HardwareEncoder.spec.ts`: finger 1 drags, finger 2 down+move+up on the same knob changes nothing and doesn't end finger 1's drag; finger 1's next move still sets the value; two mounted encoders, dragged at the same time with ids 1 and 2, each get their own value)
- [x] **3.** Step: the same guard in `HardwareSequencerStep`. (check: `HardwareSequencerStep.spec.ts`: finger 1 down, finger 2 down+up on the same step → no `toggle` from finger 2; finger 1 up → exactly one `toggle`; same for a velocity drag by finger 1 with finger 2 in between → one `changeVelocity` with finger 1's value)
- [x] **4.** `HardwareButton`, normal and hold: `pressed` per finger (a `Set` of `pointerId`s). `pressed` stays on until the last finger lets go, leaves or is cancelled. On a hold button, a second `pointerdown` during a hold is ignored, so it doesn't restart or cancel the timer. The `momentary` mode doesn't change. (check: `HardwareButton.spec.ts`: ids 1 and 2 down, id 1 up → still `pressed`, id 2 up → not `pressed`; hold button with the default `holdMs`: id 1 down, after 500 ms id 2 down+up, after another 500 ms `hold` is emitted exactly once; the existing momentary tests pass unchanged)
- [x] **5.** `HardwareButton` emits `tap` as decided above, and `Global.vue`, `Parameters.vue` and `Tracks.vue` use `@tap` instead of `@click`. (check: `HardwareButton.spec.ts`: down+up without a `click` → one `tap`; followed by a `click` with `detail: 1` → still one; a `click` with `detail: 0` → one; lifted outside the bounds, cancelled, or another mouse button → none; ids 1 and 2 down+up → one; hold and momentary → none. `Global.spec.ts`, `Parameters.spec.ts` and `Tracks.spec.ts`: their buttons work with pointer events alone)
- [x] **6.** A gesture stays on its own track: `grab` on the knob and the step, and the remembered track position in `Parameters.vue` and `Sequencer.vue`. A held step also keeps whether it was active when grabbed, so its velocity drag doesn't depend on the new track's step. (check: `Parameters.spec.ts`: grab a track knob on T01, select T05, move → T01 changes and T05 doesn't; after letting go, a new drag starts from T05's value and changes T05. `Sequencer.spec.ts`: the same for a step's toggle and velocity drag, also when the step is off on T05. In both: a gesture still changes its own track after Clear All)
- [x] **7.** Combinations across controls in one panel: a knob held (id 1) while Play/Stop, a track button, a step, a hold button and a performance button are used (id 2, 3, …). The knob's next move still sets the value on its own track. Also FILL and THROW held together while a knob turns: both stay in `heldButtons` until their own finger lets go. (check: a new test in `src/__tests__/App.spec.ts`, which mounts the whole panel, that runs these scenarios)
- [x] **8.** Knob and step: when the page is hidden, a held gesture is cancelled as on `pointercancel`, so a finger whose `pointerup` never came doesn't block the next one. (check: `HardwareEncoder.spec.ts` and `HardwareSequencerStep.spec.ts`: finger 1 down and moved, page hidden → the old value shows again and nothing more is emitted; then finger 2 turns the knob, and toggles the step)
- [x] **9.** README: under `## Party mode`, in the point about locking the tablet, say that a web page can't block iPadOS's four- and five-finger gestures, and that they should be turned off in Settings → Multitasking & Gestures. Guided Access is already described there. (check: the text is in `README.md`)
- [x] **10.** Manual check with `pnpm dev:device` on the iPhone 13 (Safari) and an Android device (Chrome): two knobs turned at the same time; a knob turned + steps tapped; a knob held + Play tapped, also as the first tap after a reload (sound must start); a knob held + Stop, Mute, a preset arrow and a page button tapped; a knob held + another track selected, then turned further (the first track changes); a knob held + Clear All held for half a second; FILL held + a knob turned + steps tapped; two performance buttons held + a knob turned; two fingers on one knob (the second does nothing); two fingers on one normal button (stays pressed until both let go). Record the result in the ticket. (check: every combination passes on both devices)
