---
id: 5
title: Tempo limits are duplicated across four files
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
The 40-240 range, the default of 90, or both appear in four files:

- `src/composables/useGroovebox.ts:143`
- `src/components/Groovebox/Global.vue:15-17`
- `src/components/BpmCalculator.vue:5,25-28`
- `src/domain/create.ts:26`

Suggested fix: one shared constant. Tempo is not a sound parameter according to the glossary, so it does not belong in `sound-parameters.ts`.

Source: HANDOVER.md, Standards #2 (code smell). Line numbers refer to commit `ef9b149`.
