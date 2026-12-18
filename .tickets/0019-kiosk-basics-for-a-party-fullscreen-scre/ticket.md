---
id: 19
title: "Kiosk basics for a party: fullscreen, screen stays on, no zooming"
status: done
created: 2026-12-18
updated: 2026-12-18
---
At a party the tablet sits on a table and anybody can grab it. The browser must not get in the way:
- Fullscreen, without the address bar. Android Chrome supports the Fullscreen API. iPhone Safari doesn't, but a web app added to the home screen does (`manifest.webmanifest` with `display: fullscreen` or `standalone`, plus the Apple meta tags). So add a web app manifest and icons. `index.html` is still called "Vite App" and has no icons.
- The screen stays on while the groovebox is open (Screen Wake Lock API, Safari 16.4+ and Chrome). The lock is lost when the page is hidden, so request it again when the page becomes visible.
- No pinch zoom, double-tap zoom, overscroll bounce, pull-to-refresh or swipe back. Viewport meta, `touch-action`, `overscroll-behavior`. iOS Safari ignores `user-scalable=no`, so check this on the device itself.
- No text selection and no long-press menu anywhere on the panel.

To decide in the spec:
- A fullscreen button on the panel, fullscreen on the first tap, or only through the home screen.
- Whether to add a service worker so it keeps working when the party Wi-Fi is bad. Samples are fetched now; check what has to be cached.
- The app name and icon.

Carried over from ticket 17 (one finger on touch screens):
- **Brave on iOS**: the first double tap on a knob zooms the page; after that it works as intended. Safari on the same iPhone doesn't zoom. Check that the page-wide zoom blocking from this ticket fixes it, in Brave on the iPhone as well as in Safari.
- **Android Chrome device check**: ticket 17's manual check was only done on an iPhone 13 (no Android device available). On Android Chrome, also check ticket 17's list: knob drag doesn't scroll; double tap resets a knob without zooming; long press on a knob/step/button shows no menu or selection; step tap toggles, step drag sets velocity without scrolling; a tapped button looks pressed; the first tap on Play gives sound; drag distances feel right.

Out of scope: locking the tablet itself (Guided Access on iOS, screen pinning on Android). Just mention these in the README.

Depends on: Open the dev server on a phone over HTTPS. Source: the tablet/party request.

## Manual check (step 8), 2026-12-18
Done by the owner. Every item passes, with these notes:
- Desktop Chrome, `pnpm build && pnpm preview` on `localhost`: the corner button enters and leaves fullscreen; the worker is active with the 6 samples cached; offline, a reload still shows the groovebox and PLAY gives sound.
- iPhone 13, Safari, `pnpm dev:device`: no fullscreen button; no pinch zoom, double-tap zoom, bounce or pull-to-refresh; no text selection or long-press menu; the screen stays on for 2+ minutes, also after switching apps and back.
- Brave on the iPhone: the first double tap on a knob no longer zooms.
- Home-screen app on the iPhone: opens without Safari bars, with the GrooVueBox name. The icon doesn't show yet: over the dev server's self-signed certificate iOS can't fetch `apple-touch-icon` and uses a fallback. The page links it and the server serves it; expected to work once the app is properly hosted over trusted HTTPS.
- Changed during this step: the icon was redrawn as a small groovebox (screen with a waveform, four knobs, four pads) in the house colours, instead of the 4×4 step grid the spec describes; the maskable and Apple icons get the `--scene-edge` background instead of white.
- Not fixable from a web page: the iOS home indicator (the swipe-up bar) stays visible; Guided Access disables its gesture.
