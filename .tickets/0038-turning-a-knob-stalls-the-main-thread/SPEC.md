# Turning a knob stalls the main thread

## Goal
Turning a knob on Android no longer stalls the main thread long enough for hits to come late or
bunch up. Three of the per-event costs are limited: the knob emits at most once per animation
frame, the engine sync runs at most once per frame, and the groovebox is saved to `localStorage`
500 ms after the last change instead of on every change. Done is: count tests show a burst of
changes within one frame gives one engine `update` at once and one after the frame, one knob emit
at once and one after the frame, and no `localStorage.setItem` until 500 ms after the last change.
By hand on Android, turning knobs during playback gives no late or bunched hits, and frame
numbers close to playing without touching anything.

## Decisions
- **No profile first.** Two Perfetto traces held only CPU scheduling data, no Chrome events. They
  showed `CrRendererMain` busy 52–85% in every 0.5 s bucket and the audio thread busy about 90%,
  but nothing about which function. The three fixes are cheap and right whatever a profile would
  show. The Android check at the end decides whether more is needed.
- **One shared per-frame throttle, leading and trailing:** a small helper
  (`src/composables/throttlePerFrame.ts`). The first call runs at once; later calls in the same
  frame run once on the next animation frame with the latest arguments. It has `flush()` (run a
  pending call now) and `cancel()` (drop it). Built on `requestAnimationFrame` and a pending flag,
  as in ticket 36. `useWaveform.ts` switches to it, the knob and the engine sync use it.
- **Engine sync:** the watch in `useGroovebox.ts` on tempo, compression, tracks and solos stays
  one deep watch, but calls `audioEngine.update` through the throttle instead of `flush: 'sync'`.
  Hits read settings at scheduling time, so a change up to one frame late is fine. No narrower
  per-track watch.
- **Storage:** `useStorage` is replaced with a plain `ref` read once from `localStorage` at start
  (the existing migrations stay). A deep watch writes it with a trailing debounce of 500 ms, no
  `maxWait`: while a knob keeps turning, nothing is saved. Pending changes are written at once on
  `pagehide` and on `visibilitychange` to hidden. Syncing between tabs (`useStorage`'s storage
  event listener) and writing the defaults before the first change are dropped.
- **Knob (`HardwareEncoder.vue`):** `update:modelValue` goes through the throttle. The knob's
  rotation and `previewValue` still follow every `pointermove`. On `pointerup` a pending value is
  emitted at once; on `pointercancel`/`lostpointercapture` it is dropped. A double-tap reset emits
  at once.
- **`state` refactor is out:** `state` stays a new object per change. If the Android check still
  shows stalls, that and a narrower engine watch become a follow-up ticket.

## Precedents to reuse
- `src/composables/useWaveform.ts`: the `requestAnimationFrame` + pending flag throttle (ticket
  36), which the helper is extracted from.
- `src/__tests__/Parameters.spec.ts`: running frames with
  `vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })` and the
  waveform throttle tests, which stay unchanged.
- `src/__tests__/useGroovebox.spec.ts`: `openWith`, `installFakeStorage`, fake timers, and the
  "is saved under groovebox" test.
- `src/__tests__/HardwareEncoder.spec.ts`: driving the knob with pointer events.
- vueuse `watchDebounced` for the storage write.
- Ticket 36 step 3: the by-hand check via `pnpm dev:device`, with fps and frames over 50 ms per
  measurement window noted in the ticket.

## Out of scope
- The `state` refactor (`state` no longer a new object per change), and re-renders of
  `Parameters.vue`, `Global.vue` and `Tracks.vue` (ticket 34 and a possible follow-up).
- A narrower engine watch per track or per setting.
- The waveform recompute itself (ticket 36).
- The drive change replacing the curve and calling `route()`, the AudioContext's `latencyHint`,
  and the audio thread's load (ticket 37).
- Syncing the groovebox between open tabs.

## Steps

- [x] **1.** Add `src/composables/throttlePerFrame.ts` with tests: a first call runs at once, more calls in the same frame run once after a frame with the latest arguments, `flush()` runs a pending call now, `cancel()` drops it. Switch `useWaveform.ts` to it, with no change in behavior. (check: `pnpm test` passes, including the new tests and the existing waveform tests in `Parameters.spec.ts` unchanged; `pnpm check` passes)
- [x] **2.** Add a test in `useGroovebox.spec.ts` that spies on `audioEngine.update`, makes five `setTrackParameter` volume changes within one frame, and expects one call at once and one more after a frame, with the engine on the last volume (fails now). Make it pass by sending the engine watch through the throttle instead of `flush: 'sync'`. Existing tests that check the engine right after several changes advance a frame. (check: `pnpm test` and `pnpm check` pass)
- [x] **3.** Add tests in `useGroovebox.spec.ts`: a burst of changes causes no `localStorage.setItem` for `groovebox` until 500 ms after the last change, then exactly one, with the latest state; `pagehide` and `visibilitychange` to hidden write a pending change at once (fails now). Make them pass by replacing `useStorage` with a `ref` read once from `localStorage` and a 500 ms `watchDebounced` write. "is saved under groovebox" advances 500 ms. (check: `pnpm test` and `pnpm check` pass)
- [x] **4.** Add tests in `HardwareEncoder.spec.ts`: five `pointermove`s within one frame give one `update:modelValue` at once and one after a frame with the latest value; `pointerup` emits a pending value at once; `pointercancel` drops it (fails now). Make them pass by emitting through the throttle, keeping rotation and `previewValue` per event. (check: `pnpm test` and `pnpm check` pass)
- [x] **5.** By hand on Android via `pnpm dev:device`, measuring as in ticket 36 step 3: play about 30 s without touching anything, then turn knobs for about 30 s on the Sound I and CRUSH pages during playback. Pass when there are no late or bunched hits and the frame numbers while turning are close to the untouched ones (about 56 fps, at most a few frames over 50 ms per window, compared with 41–46 fps and 14–19 such frames before). Note the result in the ticket and, if it doesn't pass, whether a follow-up for the `state` refactor or a narrower engine watch is needed. (check: manual, result noted in the ticket)
