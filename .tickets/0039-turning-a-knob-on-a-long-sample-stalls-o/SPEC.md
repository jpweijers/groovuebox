# Turning a knob on a long sample stalls on the waveform

## Goal
Turning a knob with a long sample selected no longer keeps the main thread busy with the
waveform. While settings change, the bars come from a small copy of the sample. 200 ms after the
last change, one exact run replaces them, so the final picture is the same as today's. Done is:
the tests below pass, one approximate run on Techno track 8's pad takes under 0.5 ms
(`pnpm bench:waveform`, full speed, now about 7 ms), and `pnpm bench:knobs` shows under 100 ms/s
of script (now about 615) and at least 50 fps (now about 24) while turning.

## Decisions
- **Approximate while turning, exact afterwards.** `computeWaveform` stays unchanged and remains
  the exact run. The approximate run is a separate function next to it in `waveform.ts`.
- **The copies are made once per sample,** when it loads in `useWaveform.ts`, from the mixed
  channels:
  - **Peaks copy:** the lowest and highest value per block, each with its original frame
    position, so that pitch, envelope and bar position are calculated from the real time. Several
    blocks per bar.
  - **Averaged copy:** the average per block, at a lower sample rate, for the lowpass. Min/max
    pairs can't be filtered correctly.
- **Which copy:** the averaged one when the filter cutoff is low enough for its rate to hold,
  otherwise the peaks copy without the lowpass. RATE may be ignored or simplified on the copies.
  Step 1 picks the peaks copy's block size, step 2 the averaged copy's rate and the switch point,
  within the tolerances and the 0.5 ms.
- **Samples of up to 1 second have no copies:** they always get the exact run, which is cheap.
- **Tolerances against `computeWaveform`,** where 1 is the display's full height:
	- Measured on a generated sample at 16 kHz, where the exact run doesn't filter with FILTER at
	    its maximum. At higher sample rates its 20 kHz lowpass can make a larger difference, mostly
	    with DRIVE or low BIT DEPTH. That's accepted: it's gone after 200 ms.
	  - VOL, PITCH, DECAY, DRIVE and BIT DEPTH, with FILTER at its maximum and RATE at 1: every bar
	    within 0.1, and 0.01 on average.
	  - FILTER turned down or RATE above 1, also combined with the others: 0.05 on average, no limit
	    per bar.
	  - Bars stop at full height: `useWaveform.ts` limits them to 1, for both runs (step 3). `computeWaveform` stays unchanged. The FILTER and RATE tolerance is measured on the limited bars.

- **Tolerances and targets are not loosened during the build.** If one can't be met, stop and
  report the measured numbers.
- **The exact run comes 200 ms after the last settings change,** not on releasing the knob. Each
  change restarts the wait. A pause of 200 ms during a turn also triggers one; that's accepted.
- **A new sample gets an exact run at once,** as now. It drops a waiting exact run and a waiting
  approximate run. An exact run also drops a waiting approximate run, so an approximate picture
  never replaces an exact one of the same settings.

## Precedents to reuse
- `src/audio/waveform.ts`: `envelope`, `shape`, `lowpass` and `decaySeconds`, shared by both runs.
- `src/composables/throttlePerFrame.ts` and its use in `useWaveform.ts`: the approximate runs stay
  limited to once per frame, and `cancel()` drops a waiting one.
- vueuse, already used in `useWaveform.ts`: `useTimeoutFn` for the 200 ms wait. It restarts, stops
  and cleans up with the scope.
- `src/__tests__/waveform.spec.ts`: generated samples and default settings.
- `src/__tests__/Parameters.spec.ts`: the mock of `waveform.ts`, `openWaveformDisplay` and
  `openWithFrames`.
- `bench/waveform.bench.ts` and `bench/knob-turning.ts` (ticket 38).

## Out of scope
- A Worker for the exact run: a possible follow-up if slow turning still causes late hits.
- The check on the tablet: done by hand separately, and doesn't block this ticket.
- Making `computeWaveform` itself faster, or reusing its buffers.
- The `state` refactor and re-renders (ticket 34).
- The drive change replacing the curve and calling `route()`, and `latencyHint` (ticket 37).

## Steps

- [x] **1.** In `waveform.ts`, add the peaks copy and the approximate run on it, with tests in `waveform.spec.ts`: on a generated sample of several seconds with low and high tones, noise and a few sharp hits, the bars stay within the first tolerance for a range of VOL, PITCH, DECAY, DRIVE and BIT DEPTH values, alone and combined; a sample of up to 1 second gives no copy. Add the approximate run on the pad to `waveform.bench.ts`. (check: `pnpm check` passes with the existing waveform tests unchanged; `pnpm bench:waveform` shows the approximate run on the pad under 0.5 ms)
- [x] **2.** Add the averaged copy and use it for low filter cutoffs, with tests on the same sample: FILTER from 20 Hz to 20 kHz and RATE from 1 to 32, alone and combined with the other settings, stay within the second tolerance. Add a case with FILTER turned down to `waveform.bench.ts`. (check: `pnpm check` passes; `pnpm bench:waveform` shows both approximate cases on the pad under 0.5 ms)
- [x] **3.** In `useWaveform.ts`, make the copies when a sample loads, use the approximate run for settings changes and run `computeWaveform` 200 ms after the last one. Tests in `Parameters.spec.ts` with a sample longer than 1 second: a burst of changes causes no `computeWaveform` call until 200 ms after the last change, then exactly one, with bars matching the last settings; switching track runs it once at once and drops the waiting runs; a short sample still gets only exact runs, with no extra one after 200 ms. Limit the bars to full height, for both runs, with a test. (check: `pnpm check` passes, with the existing recompute tests unchanged)
- [x] **4.** Run `pnpm bench:knobs main .` and note the full table in the ticket. (check: while turning, the working tree shows under 100 ms/s of script and at least 50 fps)
