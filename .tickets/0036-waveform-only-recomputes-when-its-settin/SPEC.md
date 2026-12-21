# Waveform only recomputes when its settings change

## Goal
The track display's waveform (`useWaveform` → `computeWaveform`) recomputes only when the sample
or one of the seven settings it uses changes, and at most once per animation frame while a knob
turns. Playback alone never triggers it. Done is: with the parameters page open, steps advancing
cause no `computeWaveform` calls, a burst of setting changes within one frame causes one call
right away and one after the frame, the bars still match the settings, and on Android a long
loop plays without late hits, also while turning knobs.

## Decisions
- **Explicit dependencies:** `bars` becomes a `shallowRef` written by a `watch` on the sample and
  a getter returning the seven settings (`volume`, `pitch`, `decay`, `distortion`, `filter`,
  `bitDepth`, `sampleRateReduction`), instead of a `computed` that reads the whole track.
- **Throttle per animation frame, leading and trailing:** a settings change recomputes at once
  if nothing was computed in the current frame; otherwise it waits for the next animation frame
  and computes only the latest values. The display keeps following the knob.
- **A new sample always recomputes at once** (track switch, load finished), so the bars never
  show the previous track's sample.
- **Plain `requestAnimationFrame` with one pending flag**, not vueuse's `watchThrottled` (that
  is `setTimeout`-based, not per frame).
- **No cheaper runs in this ticket:** no downsampling, array reuse or Worker. Whether that is
  needed is decided by the Android check in step 3, as a possible follow-up ticket.
- **`state` keeps changing on every step:** `pages`/`page` in `Parameters.vue` may still rebuild
  per step; the `useGroovebox` state refactor is left for later.

## Precedents to reuse
- `useRafFn` and the `watch` style already in `src/composables/useWaveform.ts`.
- `src/__tests__/Parameters.spec.ts`: `openWaveformDisplay`, `installFakeTickWorker`
  (`TickingFakeWorker`), `FakeAudioContext`, and the sweep tests' use of `vi.useFakeTimers()`
  after the sample has loaded and `vi.advanceTimersByTime` + `nextTick` to run frames.
- Ticket 32's step 5: a by-hand check via `pnpm dev:device` with the result noted in the ticket.

## Out of scope
- Downsampling, reusing arrays or a Worker for `computeWaveform` (possible follow-up).
- Stopping `state` in `useGroovebox` from changing per step, and re-renders of `Global.vue` and
  `Tracks.vue`.
- The drive change in `TrackChannel.ts` replacing the curve and calling `route()`, and the
  AudioContext's `latencyHint` (ticket 37).

## Steps

- [ ] **1.** Add a test in `Parameters.spec.ts` that wraps `computeWaveform` with `vi.mock`, opens the waveform display, plays through `useGroovebox` with fake timers, the ticking fake worker and an advancing `FakeAudioContext` time, and expects no `computeWaveform` calls while steps advance (fails now). Make it pass by replacing the `bars` computed in `useWaveform.ts` with a `shallowRef` written by a `watch` on the sample and the seven settings. (check: `pnpm test` passes, including the new test and the existing waveform tests unchanged; `pnpm check` passes)
- [ ] **2.** Add tests: five volume changes within one frame give one `computeWaveform` call at once and one more after a frame, with bars matching the last volume; switching track recomputes at once. Make them pass with a per-frame throttle (leading and trailing) on settings changes, using `requestAnimationFrame` and a pending flag, while a new sample recomputes immediately. (check: `pnpm test` and `pnpm check` pass)
- [ ] **3.** By hand on Android via `pnpm dev:device`: select a track with a long loop (e.g. the boom-bap bass), play for about 30 s without touching anything, then turn knobs on the Sound I and CRUSH pages for about 30 s; no late or bunched hits. Note the result in the ticket and whether a follow-up for cheaper runs is needed. (check: manual, result noted in the ticket)
