# Cheaper display while playing

## Goal
On a slower Android tablet, the global page with 8 tracks playing runs at 2–10 fps: the main
thread is busy ~94% of the time. Measured with the console snippet below, most of that is not the
mix display's script but the `filter: drop-shadow(...)` on the whole `.device`
(`src/components/Hardware/HardwareDevice.vue`): every repaint inside it, the mix SVG on every
frame above all, re-filters the whole device. Done is: the shadow is painted once on its own
layer and looks the same, and the mix display does less work per frame and updates at most 30
times a second, with before and after numbers from the tablet in the ticket's folder.

## Decisions
- **The shadow becomes a separate layer behind the device**: a `::before` on `.device` (or an
  empty element) with `border-radius: var(--radius-shell)`, `box-shadow: 0 34px 28px rgb(0 0 0 /
  0.52)` and `will-change: transform`, so it gets its own compositor layer. The `filter` on
  `.device` goes away. It must look the same: checked with a screenshot on the tablet before and after.
- **Keep SVG**, no canvas. The existing mix-wave tests in `Parameters.spec.ts`, which read the
  `points` of `.before`, `.after` and `.reduction`, keep passing with their assertions unchanged.
  Only `openMix()`'s setup and its `play()` helper's timing may change in step 5: with `fpsLimit`
  the frames no longer run under its mix of real and fake timers. The change makes the frames run
  as before; it doesn't change the levels the tests play or what they check.
- **`toMixPoints(columns)` in `src/audio/mix-wave.ts`** replaces `toMixPicture`: one loop over the
  columns builds three strings `{ before, after, reduction }` in today's format (`x,y` pairs
  separated by spaces, SVG of 100 by 100, y runs down, waves around the middle, reduction from the
  top, values clipped at 1 and at -24 dB). Silence for time that is not there yet is padded on the
  left inside the loop, without building an array for it.
- **`HardwareDisplay`'s `mix` prop becomes `{ before: string; after: string; reduction: string }`**.
  It only binds them; `toWavePoints`, `toReductionPoints` and `toMixX` go away. The halo and the
  reduction line bind the same `reduction` string.
- **`useMixWave` updates at most 30 times a second**, with `useRafFn`'s `fpsLimit: 30`. Nothing is
  lost: `readMix` holds 8192 samples (~170 ms) and `addMix` fills in gaps.
- **`addMix` stays as it is** (immutable, a new 200-column array per update). A ring buffer is not
  worth the risk at 30 updates a second.
- **Measured with a console snippet, not a Performance trace**: remote traces hang on the tablet.
  Each measurement is the snippet run 3 times on the tablet (Samsung, `chrome://inspect` over
  `adb`, a production build via `pnpm build && pnpm preview` with port 4173 forwarded), 8 tracks
  playing, numbers in `MEASUREMENTS.md` in the ticket's folder.

## Precedents to reuse
- `useRafFn` with `{ immediate: false }` and `pause`/`resume`, as in `useMixWave.ts` and
  `useWaveform.ts`; `fpsLimit` is an option of the same call.
- The mix-wave tests in `Parameters.spec.ts` (`heights(shape)` parses `points`) as the check that
  the picture did not change.
- `useMixWave.spec.ts`'s `readMix` spy and `run(milliseconds)` with fake timers to count frames.
- `mix-wave.spec.ts` for pure-function tests of `mix-wave.ts`.
- Ticket 29 (`68dbb81`, stop per-frame allocations) for the style of this kind of change.

## Out of scope
- Canvas rendering of the mix.
- A ring buffer in `addMix`.
- What else keeps both pages at ~34 fps without the shadow (the track page's sweep, step lights,
  other shadows and filters such as the encoders' `blur(4px)`): a later ticket if needed.
- The scheduler's 25 ms `setInterval`.

## Steps

- [x] **1.** Write `MEASUREMENTS.md` in the ticket's folder: the console snippet, how to run it on the tablet, and the measurements already taken (baseline global page; shadow off on the global page; track page with and without shadow). (check: the file holds the snippet and all four sets of 3 runs)
- [x] **2.** Replace the `drop-shadow` filter on `.device` with a separate shadow layer behind the device, as decided. (check: `pnpm check` passes; a screenshot on the tablet looks the same as before; the snippet on the global page, recorded in `MEASUREMENTS.md`, is close to the "shadow off" runs, ~34 fps)
- [x] **3.** Add `toMixPoints(columns)` to `mix-wave.ts`, not yet used, with tests in `mix-wave.spec.ts`: empty columns give a flat wave in the middle and a reduction line at the top; fewer than 200 columns are padded with silence on the left; x runs from 0 to 100 over 200 points; levels above 1 and reduction below -24 dB are clipped. (check: `pnpm test:unit --run mix-wave` passes)
- [x] **4.** Use it: `Parameters.vue` computes `toMixPoints` instead of `toMixPicture`, `HardwareDisplay` takes the three strings and the halo and the reduction line bind the same one; remove `toMixPicture`, `toWavePoints`, `toReductionPoints` and `toMixX`. (check: the mix-wave tests in `Parameters.spec.ts` pass unchanged, plus a new test that `.halo` and `.reduction` have the same `points`; `pnpm check` passes)
- [x] **5.** Limit `useMixWave` to 30 updates a second with `fpsLimit: 30`. (check: a new test in `useMixWave.spec.ts`: over 1 s of 16 ms frames while playing, `readMix` is called at most 30 times and the wave still fills; the existing tests pass)
- [x] **6.** Measure the final build on the tablet on the global page and add the numbers to `MEASUREMENTS.md`, with the change from the baseline. (check: the numbers are there; `pnpm check` passes)
