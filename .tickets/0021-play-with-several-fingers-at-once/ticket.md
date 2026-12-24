---
id: 21
title: Play with several fingers at once
status: done
created: 2026-12-18
updated: 2026-12-24
---
Follow-up to the one-finger touch ticket. Around a tablet, several people play at the same time: one person turns a knob while another taps steps, or one hand holds a track button while the other turns a knob.

Each finger must control its own control without affecting the others. `HardwareEncoder.vue` and `HardwareSequencerStep.vue` already track one `pointerId` per control, which is a good start. Check:
- Two knobs turned at the same time, and a knob plus step taps.
- Taps on other buttons while a finger holds a knob: no cancel or lost capture.
- Two fingers on the same knob: the second one is ignored.
- Swiping across steps to switch on several at once. Decide in the spec whether we want that.
- Gestures of the browser or OS with several fingers (iPad: four-finger app switching; that one can only be turned off in Settings, so note it in the README).

To decide in the spec: which combinations must work, and whether to add "hold a step, turn a knob" (parameter locks). Probably not, that is a feature of its own.

Depends on: Knobs and steps work with one finger on touch screens. Source: the tablet/party request; the user chose one finger first and several fingers later.

## Step 1: second-finger taps before building (2026-12-24)

Tried by hand on `pnpm dev:device`, holding a knob or a performance button with one finger and tapping with another. The device and browser were not stated.

- **Work:** other knobs, other performance buttons and step buttons.
- **Do nothing:** the page buttons (Mix, Sound I, Sound II, …), Play, Stop, the preset arrows and the track buttons.
- **Not reported:** Mute.

The buttons that do nothing act on `click`, so the spec was amended: they act when the finger lifts (step 5).

## Step 10: device check of the built version (2026-12-24)

Tried by hand on `pnpm dev:device`. Result reported: **everything works**, on the iPhone 13 (Safari) and an Android device (Chrome).

The report was one line for the whole list, not per device or per combination:

- Two knobs turned at the same time.
- A knob turned and steps tapped.
- A knob held and Play tapped, also as the first tap after a reload (sound starts).
- A knob held and Stop, Mute, a preset arrow and a page button tapped.
- A knob held, another track selected, then turned further (the first track changes).
- A knob held and Clear All held for half a second.
- FILL held, a knob turned and steps tapped.
- Two performance buttons held and a knob turned.
- Two fingers on one knob (the second does nothing).
- Two fingers on one normal button (stays pressed until both let go).
