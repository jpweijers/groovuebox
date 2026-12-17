# Crusher limits are defined twice

## Goal

`src/audio/Bitcrusher.ts` takes the defaults and limits of `bitDepth` and `sampleRateReduction` from `TRACK_PARAMETERS`, so they are defined only in `src/domain/sound-parameters.ts`, as the glossary says. The crusher sounds and behaves as before.

## Decisions

- Derive the values by importing `TRACK_PARAMETERS` into the worklet, instead of relying only on the existing comparison test.
- This covers the parameter descriptors (`defaultValue`, `minValue`, `maxValue`) and the two fallbacks in `process()` (`?? 16` and `?? 1`).
- Keep the existing test "declares the same limits and defaults as the sound parameters" unchanged. It must pass before and after. No new test.
- Jean-Paul checks by hand in the browser that the worklet loads, because jsdom has no audio worklets. The build stops and waits for that confirmation before the step is completed.

## Precedents to reuse

- `src/audio/TrackChannel.ts`: imports `TRACK_PARAMETERS` from `@/domain/sound-parameters.ts` and reads values inline, such as `TRACK_PARAMETERS.filter.default`. No new helper or constants.

## Out of scope

- The values themselves, and the crusher's sound processing.
- How `AudioEngine.ts` loads the worklet (`?worker&url`).
- Automated browser tests.
- The duplicated tempo limits (ticket 5).

## Steps

- [x] **1.** In `src/audio/Bitcrusher.ts`, import `TRACK_PARAMETERS` and use it for both parameter descriptors and both fallbacks. (check: `! grep -nE "(defaultValue|minValue|maxValue): [0-9]|\?\? (16|1)\b" src/audio/Bitcrusher.ts && pnpm check && pnpm build`, then by hand in both `pnpm dev` and `pnpm preview`: press play, the pattern sounds, turning BIT DEPTH down audibly crushes it, and the console shows no errors)
