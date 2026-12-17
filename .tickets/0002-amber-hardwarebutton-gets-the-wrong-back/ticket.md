---
id: 2
title: Amber HardwareButton gets the wrong backlight colour
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
`HardwareButton` accepts `color="amber"` (`src/components/Hardware/HardwareButton.vue:2`), but the CSS class is `.backlight-orange` (line 94). Amber therefore falls back to plain `orange` instead of `--light-amber`. Nothing passes `amber` yet.

Suggested fix: rename the class to `.backlight-amber`.

Source: HANDOVER.md, Bugs #2. Line numbers refer to commit `ef9b149`.
