# Knobs and steps work with one finger on touch screens

## Goal
Every control on the panel (knob, step, button) works well with a single finger on iOS Safari (iPhone 13) and Chrome on Android. A finger on a control never scrolls, zooms, selects text or opens a menu. A knob resets with a double tap, a cancelled gesture changes nothing, a tapped button visibly presses in, and the first tap on Play gives sound.

## Decisions
- **Knob reset**: a double tap in our own code, the same for mouse and touch. Two taps (pointerdown→pointerup without a drag) at most 300 ms and at most ~10 px apart reset to `defaultValue`. A tap followed by a drag doesn't count. `@dblclick` goes away.
- **Split with ticket 19**: this ticket puts `touch-action: none`, `user-select: none` and `-webkit-touch-callout: none` only on the controls themselves (`.knob` in `HardwareEncoder`, `HardwareButton`, so the steps get it too). The rest of the page (gaps, labels, viewport, pinch zoom, pull-to-refresh) belongs to ticket 19.
- **Step on `pointercancel` / `lostpointercapture`**: does nothing. No toggle, no velocity, and `previewVelocity` goes back to `props.velocity`. Same pattern as the knob's `cancelDrag`.
- **Pressed look**: `HardwareButton` keeps its own `pressed` state. `pointerdown` turns it on, and `pointerup`, `pointercancel` and `pointerleave` turn it off. The CSS becomes `.hardware-button:active, .hardware-button.pressed`. No `touchstart` trick.
- **Drag distances**: `FULL_RANGE_DRAG_PX = 125` and `VELOCITY_DRAG_DISTANCE = 100` stay as they are (CSS px). They only change if the manual check shows they feel wrong.
- **Cursor rules**: stay as they are. Touch ignores them.
- **Audio**: `play()` already calls `context.resume()` synchronously, inside the tap. We lock that in with a test and don't change the code.

## Precedents to reuse
- Pointer tests: the `pointer()` helper and the mocked `setPointerCapture`/`hasPointerCapture`/`releasePointerCapture` in `src/__tests__/Global.spec.ts`.
- Cancel pattern: `cancelDrag` + `@lostpointercapture` in `src/components/Hardware/HardwareEncoder.vue`.
- Fake Web Audio: `installFakeWebAudio` in `src/__tests__/fakeWebAudio.ts`, as `useGroovebox.spec.ts` already uses it.

## Out of scope
- Several fingers at the same time (ticket 21).
- Layout and control sizes (ticket 18).
- Zoom, selection, overscroll and fullscreen for the page outside the controls (ticket 19).
- Other drag distances for touch (`pointerType`).
- Android Chrome device check (moved to ticket 19).

## Steps

- [x] **1.** Knob: a double tap in our own code (≤ 300 ms, ≤ 10 px, no drag in between) resets to `defaultValue`. Remove `@dblclick`. The `dblclick` test in `Global.spec.ts` becomes a double-tap test. (check: new `src/__tests__/HardwareEncoder.spec.ts` with fake timers: double tap resets; tap+drag, two taps > 300 ms apart and two taps > 10 px apart don't reset; `pnpm test:unit --run` green)
- [x] **2.** Step: separate `cancelDrag` on `pointercancel` and `lostpointercapture` that doesn't toggle, doesn't emit `changeVelocity` and resets `previewVelocity`. (check: new `src/__tests__/HardwareSequencerStep.spec.ts`: tap → `toggle`; drag → `changeVelocity`; pointerdown + `pointercancel` → no emit at all; drag + `pointercancel` → no emit and the velocity display back to the old value)
- [x] **3.** `HardwareButton`: `pressed` state via `pointerdown`/`pointerup`/`pointercancel`/`pointerleave`, with CSS `:active, .pressed`. (check: new `src/__tests__/HardwareButton.spec.ts`: class `pressed` after pointerdown, gone after pointerup, after pointercancel and after pointerleave)
- [x] **4.** Touch CSS on the controls: `touch-action: none`, `user-select: none`, `-webkit-user-select: none` and `-webkit-touch-callout: none` on `.knob` and `.hardware-button`. (check: `pnpm check` green; the rules are in both components)
- [x] **5.** Lock in audio in the tap: a test showing that `play()` calls `context.resume()` synchronously, before the first `await`. (check: new test in `src/__tests__/useGroovebox.spec.ts` that fails if `resume` is only called after a microtask)
- [x] **6.** Manual device check with `pnpm dev:device` on an iPhone 13 (Safari, silent switch off): knob drag doesn't scroll; double tap resets without zooming; long press on a knob/step/button shows no menu or selection; step tap toggles, step drag sets velocity without scrolling; a tapped button looks pressed; the first tap on Play gives sound; drag distances feel right. Record the result in the ticket. (check: every item on the list passes on iPhone Safari)

  Result (2026-12-18): all items pass in Safari on the iPhone 13. Brave on iOS: the first double tap on a knob zooms the page, after that it works as intended. Accepted: page-wide zoom blocking is ticket 19. Android Chrome not checked: no device available, moved to ticket 19.
