---
id: 21
title: Play with several fingers at once
status: spec'd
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
