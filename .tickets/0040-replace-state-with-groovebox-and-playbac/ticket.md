---
id: 40
title: Replace state with groovebox and playback
status: open
created: 2026-12-21
updated: 2026-12-21
---
`useGroovebox()` returns `state`, a computed that merges the saved groovebox with the runtime state: `{ ...persistedState, ...runtimeState }` (`src/composables/useGroovebox.ts:90`). It reads `currentStep`, so it returns a new object on every step, about 8 times a second at 120 BPM. Everything that reads `state` re-renders on every step, even when nothing it shows has changed. Parameters rebuilds all 7 pages and 24 knob objects, because `pages` reads `state.value.compression`. Tracks and Global re-render too. Only the Sequencer, and only 2 of its 16 steps, needs the step.

**Goal: structure, not speed.** `pnpm bench:knobs` measures about 5 ms of script per second while playing untouched (Techno, CPU slowed 6×), so there is little speed to gain. The merge fails the deletion test: removing it takes complexity away instead of moving it. Playback gets one home, and "a step doesn't re-render Tracks" becomes something a test can check. Do this after ticket 39, which is where the measured cost is.

**The state is also writable by accident.** `Global.spec.ts:28` sets `state.value.tempo = 90`. That writes to the computed's cached copy, not to the groovebox, and it is lost on the next step.

**What changes (decided):**
- `useGroovebox()` no longer returns `state`. Instead it returns:
  - **`groovebox`**: `preset`, `tempo`, `selectedTrack`, `tracks`, `compression`
  - **`playback`**: `isPlaying`, `currentStep`, `currentHits` (see **Playback** in `GLOSSARY.md`)
- Both are read-only through a deep-readonly TypeScript type, not Vue's `readonly()` proxy, so there is no runtime cost. Changes only go through the existing functions (`setBpm`, `toggleStep`, …).
- Solo is in neither. `soloedTrackIds` becomes its own ref inside `useGroovebox.ts`, and `isTrackSoloed` stays the only way to read it.
- Types:
  - delete `GrooveBoxState`
  - rename `RuntimeState` to `Playback`, without `soloedTrackIds`
  - keep `PersistedState`
- Sequencer, Global, Tracks and Parameters switch to the new reads.
- Everything stays in `useGroovebox.ts`.

**Behaviour stays the same:**
- Reset-all while playing still stops, goes back to step 0 and clears solo.
- Loading a preset still clears solo and keeps playing.
- Existing tests only change how they read state. Tests that write directly (e.g. Global's tempo) call the functions instead.

**Test:**
- New tests mount Tracks, Global, Parameters and Sequencer with a global mixin that counts `updated` calls. After one step: 0 updates for Tracks, Global and Parameters, 1 or more for Sequencer.
- `pnpm check` and `pnpm vitest run` pass.
- `pnpm bench:knobs main HEAD`: record both untouched script numbers here. There is no pass/fail threshold, because at about 5 ms/s noise swamps any percentage. Look into it only if HEAD is clearly higher.

**Not in this ticket:**
- The module-level singleton and its setup on import (localStorage, watches, scheduler, `vi.resetModules()` in tests). That is a separate deepening that would touch every test.
- Parameters' page model: static pages, mounting only the active page, a separate display for the waveform and `lit` (architecture review candidate 3).
- Narrowing the engine sync so step toggles don't reach the engine, and not passing the whole state (candidate 2).
- Moving playback into its own file.
