---
id: 10
title: "Fix misleading names: SequencerScheduler and wave"
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
- `src/audio/SequenceScheduler.ts` exports `SequencerScheduler`. Make the file and class names match.
- `wave` in `src/components/Groovebox/Parameters.vue:106` is a fixed decorative shape, not the sample's waveform.

Source: HANDOVER.md, Standards #7 (code smell). Line numbers refer to commit `ef9b149`.
