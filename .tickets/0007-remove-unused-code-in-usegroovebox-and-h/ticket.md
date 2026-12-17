---
id: 7
title: Remove unused code in useGroovebox and HardwareEncoder
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
- `setTrackChokeGroup`, `clearTrackSequence` and `resetTrackVelocities` in `src/composables/useGroovebox.ts` (lines 135, 68 and 87) have no callers. Check that they are not meant for planned features before deleting them.
- In `src/components/Hardware/HardwareEncoder.vue`, the props `label` and `formatValue` are unused. `size` only sets `--knob-size` (line 49), which no CSS reads. Lines 186-207 are a commented-out template.

Source: HANDOVER.md, Standards #4 (code smell). Line numbers refer to commit `ef9b149`.
