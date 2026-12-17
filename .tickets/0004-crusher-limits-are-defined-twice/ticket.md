---
id: 4
title: Crusher limits are defined twice
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
The glossary says sound parameters are defined in `src/domain/sound-parameters.ts`. `src/audio/Bitcrusher.ts:12-27` repeats the defaults and limits of `bitDepth` and `sampleRateReduction` from `sound-parameters.ts:59-60`, and lines 56-57 repeat the defaults again as fallbacks. If only one side changes, the knob and the audio processor disagree.

Suggested fix: derive the worklet's values from `TRACK_PARAMETERS`, or add a test that compares the two.

Caution: `Bitcrusher.ts` is loaded as an audio worklet through `?worker&url`. If you import into it, check that it still loads in both `pnpm dev` and a production build. This has not been tried. The handover suggests handling this one separately, last, because it needs a check in the browser.

Source: HANDOVER.md, Standards #1 (conflict with the glossary). Line numbers refer to commit `ef9b149`.
