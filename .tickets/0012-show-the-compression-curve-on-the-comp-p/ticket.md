---
id: 12
title: Show the compression curve on the COMP page
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
The display is empty on the global (COMP) page: `wave` in `src/components/Groovebox/Parameters.vue` is an empty list there. Draw the compression curve instead (input level against output level), so you can see what the compression knobs do.

To decide in the spec: how the curve is drawn (the display only draws bars today), and whether attack and release, which a curve does not show, are visible in some way.

Source: split off from ticket 11 during its spec interview.
