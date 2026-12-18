---
id: 17
title: Knobs and steps work with one finger on touch screens
status: spec'd
created: 2026-12-18
updated: 2026-12-18
---
The controls use pointer events, but they were built for a mouse. On a phone or tablet:
- Dragging a knob (`HardwareEncoder.vue`) or a step's velocity (`HardwareSequencerStep.vue`) also scrolls or pans the page, because nothing sets `touch-action: none`. The browser may then send `pointercancel` and end the drag.
- Double-clicking to reset a knob to its default doesn't work on touch. On iOS a double tap zooms the page.
- A long press selects the label text or opens the iOS callout menu.
- `:active` press styles and `cursor` rules are made for a mouse. Check that a button still looks pressed when it is tapped.

Make every control work well with a single finger on iOS Safari (iPhone 13) and Chrome on Android. Check the other pointer handlers in `src/components` as well, not only these two.

Also check on iOS that the first tap starts the sound: `AudioEngine.start` resumes the context, but it has to happen inside the tap itself, not after an `await`. Note for testing: an iPhone's silent switch mutes Web Audio, so turn it off.

To decide in the spec:
- How to reset a knob on touch: a double tap handled by our own code, a long press, or something else.
- Whether the drag distances (`FULL_RANGE_DRAG_PX = 125`, `VELOCITY_DRAG_DISTANCE = 100`) still feel right when the controls are smaller on a phone.

Out of scope: several fingers at the same time (separate ticket), the layout (separate ticket).

Depends on: Open the dev server on a phone over HTTPS. Source: the tablet/party request.
