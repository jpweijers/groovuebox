# Control the compressor's make-up gain with a knob

## Goal
The browser compressor's automatic make-up gain is cancelled out, and a MAKEUP knob sets
the make-up gain instead. At 0 dB you hear only the compression. The display follows the
knob: the "after" wave is measured after the new gain, and the curve and the gain
reduction line use the knob's value instead of the automatic gain.

## Decisions
- **Placement:** the COMP page becomes two pages. COMP I: THRESHOLD, RATIO, ATTACK, MAKEUP.
  COMP II: RELEASE. Both pages are global (G / Global) and show the curve and the mix wave.
  The page buttons go from 6 to 7 columns, in this order:
  Mix, Sound I, Sound II, CRUSH, COMP I, COMP II, Timing.
- **Knob:** `makeup` in `COMPRESSION_PARAMETERS`: label `MAKEUP`, 0 to 24, step 0.1,
  default 0, unit `dB`.
- **Saved grooves:** no migration. `toCompression` fills in the default of 0 dB, so old
  grooves that relied on the automatic gain get quieter. Accepted.
- **Audio:** a `GainNode` right after the compressor. It feeds the speakers and the "after"
  analyser. Its gain is `toLinear(makeup - makeupGainDb(threshold, ratio))`.
- **No level jumps:** the correction gain changes with the existing `glide` (10 ms
  `setTargetAtTime`), in the same `update` call as threshold and ratio, so both move along
  the same curve. Exact per-sample tracking is out of scope.
- `makeup` is not an `AudioParam` of the compressor: `updateCompressor` must not pass it to
  `compressor[name]`.

## Precedents to reuse
- `glide` from `src/audio/TrackChannel.ts` for every change to the gain.
- `appliedCompression` in `AudioEngine` to skip values that haven't changed.
- `range({...})` in `src/domain/sound-parameters.ts` and `toCompression` for limits and the
  default.
- The Sound I / Sound II split in `Parameters.vue` for COMP I / COMP II, with `global: true`.
- `makeupGainDb` in `src/audio/compression.ts` for the automatic gain. Don't calculate it again.
- Tests: the fake Web Audio in `src/__tests__/fakeWebAudio.ts`, and the existing describe
  blocks in `AudioEngine.spec.ts`, `compression.spec.ts`, `useMixWave.spec.ts` and
  `Parameters.spec.ts`.

## Out of scope
- Our own compressor instead of the browser's.
- Tracking the automatic gain per sample (AudioWorklet).
- Migrating saved grooves.
- Negative make-up gain.

## Steps

- [x] **1.** Add `makeup` to `COMPRESSION_PARAMETERS`, and in `AudioEngine` put a `GainNode` between the compressor and both the speakers and the "after" analyser. Glide its gain to `toLinear(makeup - makeupGainDb(threshold, ratio))` whenever threshold, ratio or make-up changes. Don't pass `makeup` to the compressor. (check: `npx vitest --run src/__tests__/AudioEngine.spec.ts src/__tests__/sound-parameters.spec.ts`, with tests for: the routing; the gain at the defaults and at -40 dB / 9x / make-up 0 → about -11.45 dB; changing the make-up alone; no `makeup` set on the compressor; a saved state without `makeup` loads as 0)
- [x] **2.** Make the display follow the knob: `compressionCurve(threshold, ratio, makeupDb)` uses the given make-up instead of the automatic gain, and `useMixWave` passes `compression.makeup` to `addMix` instead of `makeupGainDb`. (check: `npx vitest --run src/__tests__/compression.spec.ts src/__tests__/useMixWave.spec.ts src/__tests__/Parameters.spec.ts`, with tests for: at make-up 0 the curve's top end lies below the diagonal by exactly the compression; turning MAKEUP raises the curve; the reduction line uses the knob's value)
- [x] **3.** Split COMP into COMP I (THRESHOLD, RATIO, ATTACK, MAKEUP) and COMP II (RELEASE, 3 empty knobs), both global, with 7 page buttons in the order from Decisions. (check: `npx vitest --run src/__tests__/Parameters.spec.ts` with tests for both pages' labels and units, G / Global on both, turning MAKEUP stores the value, and the 7 buttons in order; then `npm run check`)
- [x] **4.** Check by hand in Chrome and Safari: at -40 dB, 9x and MAKEUP 0, the gain reduction line returns to 0 dB between kicks, and turning THRESHOLD while playing gives no audible jump in level. (check: manual, record the result in the commit message)
