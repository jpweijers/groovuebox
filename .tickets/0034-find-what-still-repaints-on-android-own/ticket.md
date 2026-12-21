---
id: 34
title: "Find what still repaints on Android: own layers and blur"
status: spec'd
created: 2026-12-21
updated: 2026-12-21
---
After ticket 31 the global page runs at ~36 fps on the Samsung tablet with 8 tracks playing (from 3.8). Long frames still take ~2.7 s of every 10 s, and only ~0.8 s of that is script: the rest is style, layout, paint and compositing. Both pages already stopped at ~34 fps with the shadow off, so something else repaints a lot. Numbers and the measuring snippet: `.tickets/0031-cheaper-mix-display-while-playing/MEASUREMENTS.md`.

Suspects:
- **One big layer.** The whole `.device` is one scaled layer. Every change inside it (the mix SVG on every frame, the step LEDs on every 16th, the track page's sweep) repaints that area, including the background under it: `.face` and `.wood` in `HardwareDevice.vue` stack 2–4 gradients with `background-blend-mode`, which is slow to repaint.
- **Blur.** Every encoder has a `.knob:after` shadow with `filter: blur(4px)` (`HardwareEncoder.vue`).
- **LED glow.** `.led.on` in `HardwareSequencerStep.vue` turns a `box-shadow` glow on and off with the beat.

Measure first, as in ticket 31: run each experiment from the Console of `chrome://inspect` on a production build (`pnpm build && pnpm preview`, port 4173 forwarded), 8 tracks playing, the snippet 3 times, on the global page and on a track page. Reload between experiments.

1. **Baseline** of the current `main`.
2. **LCD on its own layer:** `document.querySelector('.display').style.willChange = 'transform'`
3. **No encoder blur:** `document.head.insertAdjacentHTML('beforeend', '<style>.knob::after { filter: none !important }</style>')`
4. **No LED glow:** `document.head.insertAdjacentHTML('beforeend', '<style>.led.on { box-shadow: none !important }</style>')`
5. **No blend modes:** `document.head.insertAdjacentHTML('beforeend', '<style>.face, .wood, .wood::after { background-blend-mode: normal !important }</style>')`
6. The ones that help, together.

The numbers go in `MEASUREMENTS.md` in this ticket's folder. The spec then picks the fixes that pay off, with the same look: for example `will-change`/`contain: paint` on the LCD and the step row, a soft `box-shadow` or a pre-blurred image instead of `blur(4px)`, or the face and wood textures baked into an image like `wood.png`. Anything that changes the look is checked with a screenshot on the tablet before and after.

Out of scope: the scheduler's timer (ticket 32).
