# Expose selectedTrack from useGroovebox

## Goal

The selected track is looked up once, in `useGroovebox`. `Parameters.vue`, `Tracks.vue` and `Sequencer.vue` use that `selectedTrack` instead of finding it themselves. The app behaves exactly as before.

## Decisions

- `useGroovebox()` returns `selectedTrack`, a computed `Track`.
- `state.selectedTrack` stays the index and keeps its name, because it is saved in the browser under that name. `Parameters.vue` still uses it for the track number.
- The computed is defined at module level, next to `state`, so all components share one.
- `Sequencer.vue` drops both `currentTrack` and `steps`; its template uses `selectedTrack.id` and `selectedTrack.steps`.
- One new test for `selectedTrack` in the composable, written first. No new component tests: the components only swap where the same value comes from.

## Precedents to reuse

- `src/composables/useGroovebox.ts`: `state` is a module-level `computed<GrooveBoxState>` that `useGroovebox()` returns. Do the same with `computed<Track>`.
- `src/components/Groovebox/Parameters.vue` line 32: the lookup to move, including the `!`.
- `src/__tests__/useGroovebox.spec.ts`: open a groovebox with `openWith(savedGroovebox())`, then check the returned values.

## Out of scope

- Renaming the `selectedTrack` index, or handling a saved index that is out of range.
- Functions that take a track id, such as `toggleMute(id)`; they keep doing so.
- The hard-coded step count (ticket 9).
- The unused functions in `useGroovebox` (ticket 7).

## Steps

- [ ] **1.** In `src/__tests__/useGroovebox.spec.ts`, add a test that `selectedTrack` is Kick at first, Close Hat after `selectTrack(2)`, and Kick again after `resetAllTracks()`. Then add `selectedTrack` to `src/composables/useGroovebox.ts` and return it. (check: `pnpm test:unit --run src/__tests__/useGroovebox.spec.ts && pnpm check`)
- [ ] **2.** Use `selectedTrack` from `useGroovebox()` in `Parameters.vue`, `Tracks.vue` and `Sequencer.vue`. Remove their own lookups, and the `computed` import from `Tracks.vue` and `Sequencer.vue`. (check: `! grep -rnE "tracks\[state|currentTrack" src/components && pnpm check && pnpm build`)
