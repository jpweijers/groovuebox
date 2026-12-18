# Show the live mix before and after compression on the COMP page

## Goal

The COMP page shows what the compressor does to the sound while you play. On the left is the compression curve. On the right is a scrolling wave of the whole mix, before and after compression, with a line for the gain reduction. Attack and release can be read from that line. The sound does not change.

## Decisions

Display:
- The curve is a square of 82 by 82px on the left. The wave takes the rest of the width.
- The wave shows the last 2 seconds at any tempo, in 200 columns of 10 ms. The newest sound is on the right, and it scrolls to the left.
- Both levels are mirrored around the middle, like the sample waveform. A column is the highest peak in its 10 ms, linear, where 1 is full scale. Anything higher is cut off in the picture.
- Before is dimmed (opacity 0.25). After is bright (0.82), on top, and as you hear it: with make-up gain.
- The gain reduction line hangs from the top. The top is 0 dB and the bottom is -24 dB. Deeper reduction stays at the bottom.

Gain reduction:
- Per column: after / (before * make-up gain), in dB and never above 0. Make-up gain is the one that applies when the column is measured.
- If before is below -60 dB, the reduction is 0.
- Not `DynamicsCompressorNode.reduction`: as far as we know, it is smoothed for meters and would show short releases too slowly.

Measuring:
- One `AnalyserNode` before and one after the compressor. They only listen.
- Before goes through a `DelayNode` of 6 ms, the compressor's look-ahead, so that both line up. That branch does not reach the speakers.
- Measuring never creates an `AudioContext`, because browsers only allow that after a click.

When it runs:
- Only while the COMP page is open. Opening it starts with an empty wave.
- After stop it keeps scrolling while echoes and reverb ring out. It pauses when the groovebox is stopped and all 200 columns are below -60 dB. Play starts it again.
- Empty means no wave and a flat line at the top. This is also what you see before the first play.
- Time that was not measured, such as in a background tab, counts as silence.

## Precedents to reuse

- `compressionCurve` in `src/audio/compression.ts`: already calculates the make-up gain. Extract that, don't calculate it twice.
- `KNEE_DB`, exported from `compression.ts` and used by `AudioEngine.ts`: the pattern for the look-ahead constant.
- `computeWaveform` in `src/audio/waveform.ts` and its spec: the pattern for pure functions in a new `src/audio/mix-wave.ts` with `mix-wave.spec.ts`.
- `useWaveform.ts`: the pattern for a new `useMixWave.ts`, with `useRafFn` that pauses itself.
- The `curve` prop and its SVG in `HardwareDisplay.vue`: the pattern for an optional `mix` prop. The display knows nothing about audio.
- `fakeWebAudio.ts`: extend it with an analyser.
- The "sweep" tests in `Parameters.spec.ts`: the pattern for testing with fake timers.

## Out of scope

- A wave of only the selected track after compression. That signal does not exist separately.
- Any change to the sound, the knobs or the default settings.
- Numbers, axis labels, a time grid or a threshold marker.
- Freezing the picture, or setting how much time it shows.
- Any change to the display on the other pages.

## Steps

- [x] **1.** Export the make-up gain in dB for a threshold and ratio from `compression.ts`, and let `compressionCurve` use it. (check: `compression.spec.ts`, within 0.05 dB: -40 dB and 9x gives 11.45, -18 dB and 2x gives 0.61, 0 dB gives 0; the existing curve tests pass unchanged)
- [x] **2.** Add the two analysers and the 6 ms delay to `AudioEngine`, with a method that gives the latest samples before and after, the sample rate and the audio time, or null before the first start. (check: `AudioEngine.spec.ts`: before is fed by the master through a 6 ms delay, after by the compressor; neither analyser reaches the destination; the master still goes to the destination through the compressor; before `start` the method gives null and creates no `AudioContext`)
- [x] **3.** Add `mix-wave.ts`: turn measured samples into 10 ms columns with before, after and reduction, and keep the last 200. (check: `mix-wave.spec.ts`: equal signals without make-up gain give 0 dB; half the level gives -6.02 dB; with 6 dB make-up gain, equal signals give -6 dB; silence gives 0 dB; a louder after never goes above 0 dB; overlapping measurements add no column twice; unmeasured time gives silent columns; never more than 200 columns)
- [x] **4.** Add `useMixWave.ts`, which measures on every frame while it is active. (check: new `useMixWave.spec.ts` with fake timers: fills while playing; keeps running after stop while there is sound; pauses after 2 seconds of silence; starts again on play; does not measure when inactive; is empty when activated again)
- [x] **5.** Add the optional `mix` prop to `HardwareDisplay.vue`: the square curve on the left, and the wave with its line on the right. Pass it from `Parameters.vue` on the COMP page. (check: `Parameters.spec.ts`: COMP shows the curve, before, after and the line; before the first play the wave is empty and the line is flat; after play with a signal they change; other pages show only bars; then `pnpm check`. By ear and eye in the browser: at 1x the line stays flat on hard kicks; at -40 dB and 9x it dips on every kick; a longer attack dips more slowly and a longer release recovers more slowly; after stop the tail fades out)
