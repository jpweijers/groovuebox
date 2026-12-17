# Step count is hard-coded twice

## Goal

The number of steps in a track (16) is defined once, in `src/domain/steps.ts`. `create.ts` and `SequenceScheduler.ts` use that constant. The app behaves exactly as before.

## Decisions

- New file `src/domain/steps.ts` with `export const STEP_COUNT = 16`. It is a plain number, not an object like `TEMPO`, because there is only one value.
- No new test. "loops after 16 steps" in `src/__tests__/SequenceScheduler.spec.ts` already fails if the loop length changes, and both places now share the constant.
- Tests keep their literal `16`, so they also catch an accidental change to the constant.

## Precedents to reuse

- `src/domain/tempo.ts`: a small domain file that holds only the constant.
- `src/domain/create.ts`: imports `TEMPO` from `@/domain/tempo.ts` and uses it inline. Import `STEP_COUNT` from `@/domain/steps.ts` the same way in both files, with no local copies.

## Out of scope

- The CSS grid in `src/components/Groovebox/Sequencer.vue` (`repeat(16, ...)`) and its four beat groups.
- The `16` in the swing code (`isSwungStep`, `calculateSwingOffset`, `swingDivision`): that is a time division.
- The `16` in `bitDepth`.
- Making the step count adjustable, or changing saved grooveboxes with a different number of steps.
- Renaming `SequencerScheduler` or its file (ticket 10).

## Steps

- [x] **1.** Add `src/domain/steps.ts` and use `STEP_COUNT` for the `steps` array in `src/domain/create.ts` and for the wrap-around in `advance()` in `src/audio/SequenceScheduler.ts`. (check: `! grep -nE "length: 16|% 16" src/domain/create.ts src/audio/SequenceScheduler.ts && pnpm check`)
