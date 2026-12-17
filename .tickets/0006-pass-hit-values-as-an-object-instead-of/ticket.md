---
id: 6
title: Pass hit values as an object instead of loose arguments
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
`ScheduledHit` (`src/audio/SequenceScheduler.ts:15`) is unpacked into the six arguments of `playSample` (`src/audio/AudioEngine.ts:70`), which passes three of them on to `TrackChannel.play` (`src/audio/TrackChannel.ts:135`). Adjacent numbers are easy to swap by accident.

Suggested fix: pass a hit object. The `playSample` mock in `src/__tests__/SequenceScheduler.spec.ts:21` uses the current argument order and has to change too.

Source: HANDOVER.md, Standards #3 (code smell). Line numbers refer to commit `ef9b149`.
