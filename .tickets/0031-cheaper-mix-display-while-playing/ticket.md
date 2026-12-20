---
id: 31
title: Cheaper mix display while playing
status: spec'd
created: 2026-12-20
updated: 2026-12-20
---
While the global page shows the mix wave and music plays, every animation frame does a lot of work on the main thread:

- `useMixWave` (`src/composables/useMixWave.ts`) calls `addMix` (`src/audio/mix-wave.ts`), which builds a new column array (`[...wave.columns, ...added].slice(-COLUMN_COUNT)`, 200 columns).
- `Parameters.vue` turns that into `toMixPicture(columns)`: 200 new objects.
- `HardwareDisplay.vue` maps it four times (`mix.map(...)` for before, after and twice for the reduction lines) and builds SVG point strings (`toWavePoints`, `toReductionPoints`), and Vue patches four SVG shapes.

On a slower Android phone this competes with the scheduler's 25 ms `setInterval` (see the scheduler ticket) and with input handling.

Options for the spec:
- Draw the mix on a `<canvas>` from the columns directly, without Vue patching SVG.
- Or keep SVG but update at most at 30 fps, and/or compute the point strings once per frame instead of per shape (the two reduction lines use the same points).
- Avoid building new arrays per frame where it is cheap to do so.

What it looks like must not change (or only within what the spec decides). Test: the existing `useMixWave.spec.ts` / `mix-wave.spec.ts` / `HardwareDisplay` tests keep passing; a test shows the chosen limit (e.g. frames per second, or one point string for both reduction lines).

Measure before and after on Android: `chrome://inspect` → Performance, global page, 8 tracks playing.
