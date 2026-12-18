---
id: 18
title: Fit the groovebox on a landscape screen, from iPhone 13 to tablet
status: done
created: 2026-12-18
updated: 2026-12-18
---
The layout assumes a desktop. `HardwareDevice.vue` is `min(1180px, 96vw)` wide with 64px padding around it and a face at least 620px high. `Groovebox.vue` puts Tracks, Parameters and Global in three columns, with 16 steps below. On an iPhone 13 in landscape (844 × 390 CSS px, less with the Safari bars) the page scrolls and the controls are tiny. On a typical Android tablet in landscape (about 1280 × 800) it almost fits, but not quite.

The whole groovebox must fit the screen without scrolling in landscape, from 844 × 390 up to tablet size, and still look like the same piece of hardware. Controls must stay big enough to hit with a finger (about 44px as a guide). Labels of 8px become unreadable when scaled down.

Simply scaling everything down doesn't work on the phone: fitting about 1180 × 720 into 844 × 390 means a scale of roughly 0.5, so knobs of about 30px and labels of 4px. The phone probably needs its own arrangement.

To decide in the spec:
- One layout that shrinks (container queries, clamp) or separate layouts per size. Which sizes: phone landscape, tablet landscape, desktop.
- What to leave out or move on the phone: the wood sides, the header, the BPM calculator under the groovebox, the screws. Maybe pages or tabs, for example steps and sound on one view, mixer and compressor on another.
- What happens in portrait: a "turn your device" message, or just a scrolling page.
- Safe areas (notch) with `viewport-fit=cover` and `env(safe-area-inset-*)`.

Out of scope: a real portrait layout, kiosk features such as fullscreen and keeping the screen awake (separate ticket).

Depends on: Open the dev server on a phone over HTTPS. Can be built next to the touch ticket. Source: the tablet/party request.

## Manual check (step 6), 2026-12-18
Run with `pnpm dev:device`. Every item passes:
- iPhone 13, Safari, landscape: everything visible without scrolling, nothing under the notch, background edge to edge. A knob drag, a step tap, a step drag and Play work.
- iPhone, portrait: small but everything visible, no scrolling.
- Chrome DevTools at 1280 × 800: fits without scrolling, barely scaled down.
- Desktop at 1180 px or wider: looks the same as before, apart from the outer spacing.
