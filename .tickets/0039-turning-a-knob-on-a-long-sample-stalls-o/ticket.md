---
id: 39
title: Turning a knob on a long sample stalls on the waveform
status: spec'd
created: 2026-12-21
updated: 2026-12-21
---
Turning a knob while a long sample is selected keeps the main thread almost fully busy. Ticket 38 limited the engine sync, the saves and the knob's emits to once per frame, which made turning steadier. The waveform recompute, already limited to once per frame by ticket 36, is now the main cost.

**Measured (ticket 38, `pnpm bench:knobs HEAD~2 HEAD~1` at `ede5d11`, Mac with the CPU slowed 6×, Techno track 8):** while turning PITCH, about 615 ms of script per second and 963 ms/s of all main-thread work, at about 24 fps. Untouched: about 5 ms/s of script at 60 fps. Ticket 38 changed fps while turning from 19 to 24 and long tasks from 3.3 to 0.9 a second, but not the script time.

**One run of `computeWaveform` (`pnpm bench:waveform`, full speed):** 0.24 ms for Techno's kick (0.5 s), 7.0–7.3 ms for track 8's pad (`BOS_HDT_130_Synth_Pad_Loop_Ground_Fm.wav`, 14.8 s, 24-bit stereo). At 6× slowdown that's about 42 ms per run, once per frame, matching the script time above. On the tablet, ticket 38's step 5 found less lag than before, but not gone.

**Why it's slow (`src/audio/waveform.ts`):** each run processes every frame of the sample until the decay ends, and at the default decay (2000, the maximum) that is the whole sample: about 650,000 frames for the pad. Per frame it mixes the channels and applies the envelope, the crusher and the distortion curve. Then it runs a lowpass over everything, and only at the end reduces it all to 254 bars. Each run also allocates two `Float32Array`s the length of the sample (`signal` and `times`, about 5 MB for the pad), which adds garbage-collection pressure.

**Possible fixes:**
- **Compute on a shorter copy of the sample.** Downsample once per sample, when it loads, to a rate that still gives 254 accurate peaks, and compute on that. The bars are peaks per slice, so the downsampling must keep the peaks, for example as min/max per block. The lowpass and the crusher would have to be recalculated for the lower rate. Check against `waveform.spec.ts` that the bars stay close enough.
- **Reuse the buffers** instead of allocating `signal` and `times` on every run.
- **Compute in a Worker,** so the main thread only receives the 254 bars. That removes the cost from the main thread without making the computation cheaper, and the bars could then lag a frame or more behind.
- **Skip work during a turn:** while a knob turns, compute less often or at lower precision, and compute exactly once the knob is released.

**Decisions for the spec:**
- Which fix, or which combination. Downsampling likely gives the most and keeps the code where it is.
- How close the bars must stay to the current ones, and how the tests check that.
- Whether the display may lag behind the knob, if a Worker is chosen.

**Test:**
- `pnpm bench:waveform`: one run on the pad well under 1 ms, compared with 7 ms now.
- `pnpm bench:knobs <before> <after>`: script while turning on Techno track 8 down from about 615 ms/s towards the kick's level (about 33 ms/s with the old Boom Bap scenario), and fps while turning close to 60.
- `waveform.spec.ts` stays green.
- By hand on the tablet: turn knobs on Techno track 8 during playback, with no late or bunched hits.

**Not in this ticket:**
- The `state` refactor and re-renders (ticket 34).
- The drive change replacing the curve and calling `route()`, and the AudioContext's `latencyHint` (ticket 37).
