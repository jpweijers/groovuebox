# Play with several fingers at once

## Goal
Several fingers, from one or more people, can operate the panel at the same time. Each finger controls only its own control. A second finger on a control that is already held is ignored, and no finger cancels another finger's gesture or takes over its pointer capture.

## Decisions
- **Combinations that must work**:
  1. Two knobs turned at the same time, each with its own value.
  2. One knob turned while another finger taps steps (toggle and velocity drag).
  3. Holding a knob while another finger taps Play/Stop, a track button or a hold button (Clear All / Reset). The knob keeps its capture and its value.
  4. Two fingers on the same knob or step: the second finger is ignored until the first lets go.
  5. Two fingers on the same button: the button stays `pressed` until the last finger lets go. A second finger on a hold button doesn't restart the hold and doesn't cancel it.
- **Swiping across steps** to switch on several at once: not added.
- **Parameter locks** (hold a step, turn a knob): not added. Holding a step while turning a knob just does both separately.
- **OS gestures**: a web page can't block iPadOS's four- and five-finger gestures. The README's Party mode gets a note telling you to turn them off in Settings.
- **Device check**: iPhone 13 (Safari), two to three fingers. iPad and Android are not checked.

## Precedents to reuse
- One `pointerId` per control, with `@pointercancel`/`@lostpointercapture` → `cancelDrag`: `src/components/Hardware/HardwareEncoder.vue` and `HardwareSequencerStep.vue`. The fix is a guard in `startDrag` (`if (pointerId !== null) return`), not a new structure.
- Pointer tests: the local `pointer()` helper and the mocked `setPointerCapture`/`hasPointerCapture`/`releasePointerCapture` in `src/__tests__/HardwareEncoder.spec.ts`, `HardwareSequencerStep.spec.ts`, `HardwareButton.spec.ts` and `Global.spec.ts`. Each helper gets an optional `pointerId` argument (default `1`), so existing tests stay unchanged.
- Hold tests with fake timers: `src/__tests__/HardwareButton.spec.ts`.
- README: the numbered list under `## Party mode`.

## Out of scope
- Swiping across steps to switch on several at once.
- Parameter locks.
- Different behavior per `pointerType`.
- iPad and Android device checks.

## Steps

- [ ] **1.** Knob: a `pointerdown` while another `pointerId` is active is ignored (no new capture, no change to the start position or value). The first finger keeps working; after it lets go, a new finger can start. (check: `HardwareEncoder.spec.ts`: finger 1 drags, finger 2 down+move+up on the same knob changes nothing and doesn't end finger 1's drag; finger 1's next move still sets the value; two mounted encoders, dragged at the same time with ids 1 and 2, each get their own value; `pnpm test:unit --run` green)
- [ ] **2.** Step: the same guard in `HardwareSequencerStep`. (check: `HardwareSequencerStep.spec.ts`: finger 1 down, finger 2 down+up on the same step → no `toggle` from finger 2; finger 1 up → exactly one `toggle`; same for a velocity drag by finger 1 with finger 2 in between → one `changeVelocity` with finger 1's value)
- [ ] **3.** `HardwareButton`: `pressed` per finger (a `Set` of `pointerId`s). `pressed` stays on until the last finger lets go, leaves or is cancelled. On a hold button, a second `pointerdown` during a hold is ignored, so it doesn't restart or cancel the timer. (check: `HardwareButton.spec.ts`: ids 1 and 2 down, id 1 up → still `pressed`, id 2 up → not `pressed`; hold button: id 1 down, after 500 ms id 2 down+up, after another 500 ms `hold` is emitted exactly once)
- [ ] **4.** Combinations across controls in one panel: a knob held (id 1) while Play/Stop, a track button, a step and a hold button are tapped (id 2, 3, …). The knob gets no `pointercancel`/`lostpointercapture`, and its next move still sets the value. (check: new test in `src/__tests__/App.spec.ts` or `Global.spec.ts` (wherever the panel is already mounted) that runs this scenario and checks the knob's value after the last move)
- [ ] **5.** README: a point under `## Party mode` saying iPadOS's four- and five-finger gestures can't be blocked from a web page and should be turned off in Settings → Multitasking & Gestures (and that Guided Access keeps the app in front). (check: the text is in `README.md`; `pnpm check` green)
- [ ] **6.** Manual check with `pnpm dev:device` on the iPhone 13 (Safari): two knobs turned at the same time; a knob turned + steps tapped; a knob held + Play tapped; a knob held + Clear All held for 1 s; two fingers on one knob (the second does nothing); two fingers on one button (stays pressed until both let go). Record the result in the ticket. (check: every combination passes on iPhone Safari)
