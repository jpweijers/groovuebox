# Show the sample's real waveform on the display

## Goal

The display shows the real waveform of the selected track's sample, reshaped by that track's settings, from the moment the page opens. While playing, each hit of that track sweeps through the bars from left to right.

## Decisions

**Picture**
- The width always covers the whole sample at normal pitch. Pitching up leaves space on the right; pitching down pushes the end off the display.
- 64 bars that together fill the width. A bar's height is the highest peak in its slice of time, where 100% is full scale. Heights are not scaled up per sample. Left and right are averaged first.
- Reshaped by volume, pitch, decay, drive, filter, bit depth and rate, in the order of the real channel: pitch, decay, crusher, drive, filter, volume. Step velocity does not count.
- The effects are calculated, not rendered through Web Audio.
- Empty on the COMP page, for tracks without a sample, while a sample loads and when loading fails.

**One place for the shape**
- `src/audio/waveform.ts` holds the pure function: sample + settings → bar heights.
- `src/composables/useWaveform.ts` is the only code that calls it, and gives `Parameters.vue` reactive bar heights. A later ticket can render through the real effects by changing only the inside of this composable.

**Loading**
- The selected track's sample loads when the page opens and when the selection changes. The engine keeps it, so Play does not fetch it again.
- All samples are decoded with an `OfflineAudioContext`, which needs no click. The `AudioContext` is still only created by `start`: `update` relies on that.
- If loading fails for the display, the bars stay empty and no error is thrown. Play still reports its own error and tries again.

**Sweep**
- When a hit starts, all bars dim and return to full brightness from left to right as it plays. When the hit ends, all bars are bright.
- A hit ends when the sample or its decay ends, when the groovebox stops, or when another track in its choke group is hit. A new hit starts the sweep again.
- The sweep starts when the hit is heard, not when it is scheduled, so swing and offset are included.
- Muted tracks sweep too: the display shows that the track is triggered, like the step lights.

## Precedents to reuse

- `onStep` and `scheduleVisibleStep` in `src/audio/SequenceScheduler.ts`: the pattern for a new `onHit` callback, including its cleanup through `visualTimers`.
- `RuntimeState` in `src/domain/groovebox-state.interface.ts`: where the current hits go, next to `currentStep`.
- `loadOnce` in `src/audio/AudioEngine.ts`: every sample load goes through it.
- `createDistortionCurve` in `src/audio/TrackChannel.ts`: export and reuse it, do not copy it. The same goes for the filter's Q.
- `TRACK_PARAMETERS`: for limits such as the decay maximum.
- `@vueuse/core`, already used for `useStorage`: `useRafFn` for the sweep.
- `src/__tests__/fakeWebAudio.ts`: extend these fakes instead of writing new ones.

## Out of scope

- The compression curve on the COMP page (ticket 12).
- Rendering the waveform through the real effects.
- Delay, reverb, pan, compression, swing and offset in the shape.
- Loading all samples when the page opens.
- Zooming or scrolling through long samples.

## Steps

- [ ] **1.** Add `src/audio/waveform.ts`, which turns a sample into 64 bar heights, with volume, pitch and decay. (check: new `waveform.spec.ts`: a known signal gives the expected heights, half volume halves them, an octave up empties the right half, a short decay silences the end)
- [ ] **2.** Add the crusher and drive to the waveform, sharing `createDistortionCurve`. (check: `waveform.spec.ts`: 1 bit silences quiet parts, a higher rate holds samples, drive raises quiet parts)
- [ ] **3.** Add the lowpass filter to the waveform, sharing its Q with `TrackChannel.ts`. (check: `waveform.spec.ts`: a low cutoff nearly removes a high tone and keeps a low one)
- [ ] **4.** Let `AudioEngine` load one sample on request, without creating an `AudioContext`, and decode all samples with an `OfflineAudioContext`. (check: new `AudioEngine.spec.ts`: loading creates no `AudioContext`, and Play afterwards does not fetch that sample again; `useGroovebox.spec.ts` still passes)
- [ ] **5.** Add `useWaveform` and use it in `Parameters.vue` instead of the hard-coded list. In `HardwareDisplay.vue`, let the bars fill the width and key them by index, because heights can repeat. (check: `Parameters.spec.ts`: the bars follow the selected track and its volume, and are empty on COMP, for Track 7 and after a failed load)
- [ ] **6.** Add `onHit` to `SequenceScheduler`. (check: `SequenceScheduler.spec.ts`: it fires at the hit's time including offset, and not after `stop`)
- [ ] **7.** Keep the current hit per track in `RuntimeState`; clear it on stop, on Clear All and when the track is choked. (check: `useGroovebox.spec.ts`: one test for each of those cases)
- [ ] **8.** Sweep the bars during a hit. (check: `Parameters.spec.ts`: halfway through a hit the left half is bright and the right half dim, and all bars are bright after it ends and after Stop; then `pnpm check`)
