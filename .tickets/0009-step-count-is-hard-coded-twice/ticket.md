---
id: 9
title: Step count is hard-coded twice
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
`16` appears as the step count in `src/domain/create.ts:37` and `src/audio/SequenceScheduler.ts:132`.

Suggested fix: one shared constant. The `16` in the swing code is a time division, not the step count, so leave it alone.

Source: HANDOVER.md, Standards #6 (code smell). Line numbers refer to commit `ef9b149`.
