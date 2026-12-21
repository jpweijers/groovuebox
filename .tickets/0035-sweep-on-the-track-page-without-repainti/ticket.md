---
id: 35
title: Sweep on the track page without repainting every frame
status: open
created: 2026-12-21
updated: 2026-12-21
---
While a hit plays, the track page's display sweeps over the waveform: the bars the hit has passed are bright, the rest dim. Today that costs work on every animation frame:

- `useWaveform` (`src/composables/useWaveform.ts`) runs a `useRafFn` without a frame limit that sets `now` on every frame while the hit goes by.
- `lit` is recalculated from it, and `HardwareDisplay.vue` switches the `dim` class on the 254 `<i>` bars (`BAR_COUNT`) that the sweep has passed.
- `.dim` changes a bar's `opacity` (0.82 → 0.25). The bars have no layer of their own, so the browser repaints that strip of the LCD, and with it whatever of the device is underneath, on every frame for as long as the hit sounds.

On the Samsung tablet the track page ran at ~35 fps with the device's shadow off (ticket 31's `MEASUREMENTS.md`), with more long-frame script than the global page (~1.5 s vs ~0.4 s per 10 s); the sweep is a likely part of that.

Idea: draw the bars once, all bright, and don't change them during a hit. One element on its own layer covers the part not played yet, and only its `transform` (`scaleX` or `translateX`) changes: that is done by the compositor, without style, layout or paint. Vue then updates one `style` per frame instead of up to 254 classes. A step further: run the strip as a CSS animation that lasts as long as the hit shows (`displaySeconds`), started when the hit starts. Then nothing runs on the main thread per frame and `useWaveform`'s `useRafFn` can go.

Questions for the spec:
- **The look.** A strip in the LCD's colour (`--lcd-face`) at about 70% opacity over bars at 0.82 gives the same brightness as 0.25 (0.82 × 0.3 ≈ 0.25). But the LCD has an inset `box-shadow` vignette, so a flat strip may look slightly different near the ends. Alternatives: two copies of the bars (a dim one underneath, a bright one on top in a container that moves), or `clip-path` (check whether Chrome on Android composites its animation). Checked with a screenshot on the tablet before and after.
- **rAF with `transform` or a CSS animation.** A CSS animation also has to be restarted or stopped correctly on a new hit, a stop, a track change, and when the sample arrives while a hit is already going by (as `useWaveform`'s watcher handles today).
- **Tests.** The sweep tests in `Parameters.spec.ts` read the `dim` class of every bar (`dimmed()`); they move to the strip's position (or the animation's duration and start).

Measure before and after with ticket 31's snippet: track page, 8 tracks playing, a track with a long sample selected so the sweep runs most of the time, 3 runs each on a production build. Compare also with a short sample, where the sweep ends straight away: that difference is the most this ticket can gain.

Related: ticket 34 (own layers and blur) measures the rest of the device; out of scope here. The global page's mix display was ticket 31.
