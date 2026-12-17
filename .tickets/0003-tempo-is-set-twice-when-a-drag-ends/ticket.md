---
id: 3
title: Tempo is set twice when a drag ends
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
`src/components/Groovebox/Global.vue:19-20` calls `setBpm` on both `update:model-value` and `change`, so the tempo is set twice when a drag ends. This is harmless.

Suggested fix: remove the `change` handler.

Source: HANDOVER.md, Bugs #3. Line numbers refer to commit `ef9b149`.
