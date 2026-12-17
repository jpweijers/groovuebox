---
id: 8
title: Expose selectedTrack from useGroovebox
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
The selected track is looked up in three components in `src/components/Groovebox/`: `Parameters.vue:32`, `Tracks.vue:10` and `Sequencer.vue:8-9`. `Sequencer.vue` calls it `currentTrack`, the others `selectedTrack`.

Suggested fix: expose `selectedTrack` from `useGroovebox`.

Source: HANDOVER.md, Standards #5 (code smell). Line numbers refer to commit `ef9b149`.
