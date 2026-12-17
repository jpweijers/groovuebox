# Show the compression curve on the COMP page

## Goal

The display on the COMP page shows the compression curve: input level against output level, as you really hear it. It follows the threshold and ratio knobs as you turn them.

## Decisions

- A thin line in the LCD ink colour, with input from left to right and output from bottom to top. Both axes run from -60 to 0 dB and fill the wave area.
- The curve is the real result of the browser's compressor, including its soft knee and automatic make-up gain. At the default settings it therefore almost coincides with the diagonal (about 0.6 dB off). That is correct.
- A faint diagonal, as dim as the dimmed waveform bars (opacity 0.25), shows "no compression".
- Attack and release do not change the picture. Their values stay visible as text.
- The knee stays at 30 dB, the browser's default, but is now set explicitly, so the sound and the curve share one constant.
- The curve is calculated, not measured through Web Audio. The formula, checked against Firefox's compressor (levels are linear, T = threshold, K = knee):
  - Below T: output = input.
  - From T to T + K: `T + (1 - exp(-k * (x - T))) / k`. `k` is found by bisection, so that the slope in dB at the end of the knee is 1 / ratio.
  - Above the knee: a straight line in dB with slope 1 / ratio.
  - Make-up gain over everything: `(1 / output at 0 dB input) ^ 0.6`, with the output before make-up gain.

## Precedents to reuse

- `computeWaveform` in `src/audio/waveform.ts` and its `waveform.spec.ts`: the pattern for a pure function in a new `src/audio/compression.ts` with its own `compression.spec.ts`. It returns points from 0 to 1 on both axes.
- `FILTER_Q`, shared by `TrackChannel.ts` and `waveform.ts`: the pattern for the shared knee. Export it from `compression.ts` and import it in `AudioEngine.ts`.
- `HardwareDisplay.vue`: add an optional `curve` prop. With a curve it draws an SVG instead of the bars. It knows nothing about compression.
- `.wave i.dim`: the opacity of the diagonal.
- `FakeCompressor` in `src/__tests__/fakeWebAudio.ts`: extend it with `knee`.
- No composable: a `computed` in `Parameters.vue` is enough, because nothing loads or animates.

## Out of scope

- Showing attack and release in the picture, a live level or a gain reduction meter.
- A knob for the knee, or any change to the sound or the default settings.
- A threshold marker, axis labels or numbers in the graph.
- Any change to the waveform on the other pages.

## Steps

- [ ] **1.** Add `src/audio/compression.ts` with the knee constant and the function that turns threshold and ratio into curve points. (check: new `compression.spec.ts`, within 0.05 dB: -40 dB and 9x gives -48.55, -28.55, -12.01 and -7.63 dB for inputs of -60, -40, -20 and 0 dB; -60 dB and 20x gives -35.67, -20.02, -17.22 and -16.22 dB; threshold 0 dB gives output equal to input)
- [ ] **2.** Let `AudioEngine` set the compressor's knee from that constant. (check: `AudioEngine.spec.ts`: after `start`, the knee is 30, with a fake that starts at another value)
- [ ] **3.** Add the optional `curve` prop to `HardwareDisplay.vue` and pass it from `Parameters.vue` on the COMP page. (check: `Parameters.spec.ts`, replacing "is empty on the COMP page": COMP shows a curve and a diagonal and no bars; threshold and ratio change the curve, attack and release do not; other pages show bars and no curve; then `pnpm check`. By eye: the line is equally thin everywhere and bends clearly at -40 dB and 9x)
