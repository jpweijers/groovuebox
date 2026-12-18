# Kiosk basics for a party: fullscreen, screen stays on, no zooming

## Goal
At a party the tablet sits on a table and anybody can grab it; the browser must not get in the way. The groovebox can go fullscreen (a corner button where the Fullscreen API exists, the home-screen app everywhere else), the screen stays on while it is open, nothing zooms, bounces, refreshes, selects text or opens a long-press menu, and after one visit it works without network.

## Decisions
- **Fullscreen**: two routes.
  - A small, dim icon button (⛶ / ✕) in the **top-right corner of the scene**, off the device: not scaled with it, inside the scene's safe-area padding (`max(12px, env(safe-area-inset-*))`). It toggles fullscreen; the icon shows what the next tap does. Hidden when the Fullscreen API isn't supported (iPhone Safari) or when the page already runs as an installed app (`display-mode: fullscreen` or `standalone`).
  - The home-screen app: web app manifest plus Apple meta tags, so "Add to Home Screen" (iOS) / "Install app" (Android) opens it without browser bars.
- **Web app manifest and service worker** come from `vite-plugin-pwa` (dev dependency), configured in `vite.config.ts`:
  - manifest: `name` and `short_name` `GrooVueBox`, `display: 'fullscreen'`, `orientation: 'landscape'`, `theme_color` and `background_color` `#080908` (`--scene-edge`), `start_url: '/'`, icons from the generator below.
  - `registerType: 'autoUpdate'`; no worker in `pnpm dev` (`devOptions.enabled` stays off).
  - Workbox pre-caches everything on the first visit: the built bundle, `index.html`, `wood.png`, the icons and **all 6 samples** (13 MB). `globPatterns` include `wav`, `png`, `ico`, `svg`; `maximumFileSizeToCacheInBytes` is raised above the largest sample.
- **Name**: `GrooVueBox`, in the `<title>`, the manifest and `apple-mobile-web-app-title`.
- **Icon**: `public/icon.svg`, drawn in the house style: dark device face `#272927`, a 4×4 grid of steps with a few lit in `--light-green` / `--light-amber`, rounded corners. The PNGs and `favicon.ico` are generated with `@vite-pwa/assets-generator` (dev dependency, preset `minimal-2023`) through a script `pnpm generate-pwa-assets`; the generated files are committed.
- **Zoom, bounce and selection**, page-wide:
  - viewport meta adds `maximum-scale=1, user-scalable=no`.
  - `main.css` on `html, body`: `overscroll-behavior: none`, `touch-action: none`, `user-select: none`, `-webkit-user-select: none`, `-webkit-touch-callout: none`. Ticket 17's per-control rules stay.
  - `useKiosk()` calls `preventDefault` on `gesturestart` (iOS pinch) and `contextmenu` (long-press menu) on the document.
- **Screen stays on**: VueUse's `useWakeLock()`, which already requests the lock again when the page becomes visible. `useKiosk()` requests it on mount; if that fails or isn't active, it requests it again on the first `pointerdown`.
- **Swipe back**: no code. The home-screen app has no browser back gesture on iOS; Android's system back gesture can't be blocked by a page, so the README points to screen pinning.

## Precedents to reuse
- Composables in `src/composables/` built on VueUse, like `useFitScale` on `useElementSize`: `useKiosk` uses `useWakeLock`, `useEventListener`; the fullscreen button uses `useFullscreen`.
- Testing VueUse composables by mocking `@vueuse/core` with `vi.mock(..., importOriginal)`, as in `src/__tests__/useFitScale.spec.ts`.
- Safe-area padding `max(12px, env(safe-area-inset-*))` from the scene in `HardwareDevice.vue`.
- Ticket 17's touch CSS (`touch-action`, `user-select`, `-webkit-touch-callout`) in `HardwareButton.vue` / `HardwareEncoder.vue`, now page-wide.
- A final manual check step whose result is written into the ticket, as in tickets 17 and 18.

## Out of scope
- Locking the tablet itself (Guided Access on iOS, screen pinning on Android): only mentioned in the README.
- The Android Chrome device check (ticket 17's list and the fullscreen button on Android): no Android device yet; it stays open for a later ticket.
- Testing the service worker on a phone: Chrome won't register a worker over the dev server's self-signed certificate. Offline is checked on desktop `localhost`.
- An update prompt or "new version" message: `autoUpdate` just takes the new version.
- Removing ticket 17's per-control touch CSS.

## Steps

- [ ] **1.** Icon: `public/icon.svg` in the house style; add `@vite-pwa/assets-generator` and a `generate-pwa-assets` script (preset `minimal-2023`, source `public/icon.svg`); run it and commit the PNGs and the new `favicon.ico`. (check: `pnpm generate-pwa-assets` succeeds; `public/` has `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`, `favicon.ico`; `pnpm check` green)
- [ ] **2.** `index.html`: `<html lang="en">`, title `GrooVueBox`, viewport with `maximum-scale=1, user-scalable=no` (keeping `viewport-fit=cover`), `apple-mobile-web-app-capable`, `mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style` `black-translucent`, `apple-mobile-web-app-title` `GrooVueBox`, `theme-color` `#080908`, `apple-touch-icon` link. (check: `grep` finds each of these in `index.html`; `pnpm build` green)
- [ ] **3.** `vite-plugin-pwa` in `vite.config.ts` with the manifest and Workbox settings from Decisions. (check: `pnpm build` green; `dist/manifest.webmanifest` has `"name":"GrooVueBox"` and `"display":"fullscreen"`; `dist/sw.js` contains all 6 `samples/*.wav`, `wood.png` and `index.html`; `dist/index.html` links the manifest)
- [ ] **4.** Page-wide CSS in `main.css` on `html, body`: `overscroll-behavior: none`, `touch-action: none`, `user-select: none`, `-webkit-user-select: none`, `-webkit-touch-callout: none`. (check: `pnpm check` green; the rules are in `main.css`)
- [ ] **5.** `useKiosk()` in `src/composables/useKiosk.ts`, called in `App.vue`: `preventDefault` on the document's `gesturestart` and `contextmenu`; wake lock via `useWakeLock`, requested on mount and again on the first `pointerdown` if not active. (check: new `src/__tests__/useKiosk.spec.ts` with `useWakeLock` mocked: `request('screen')` on mount; a `pointerdown` while not active requests again, while active doesn't; dispatched `gesturestart` and `contextmenu` events are `defaultPrevented`; `pnpm check` green)
- [ ] **6.** `FullscreenButton.vue` in `src/components/`, in the scene's top-right corner inside the safe-area padding, using `useFullscreen` on the document: toggles, icon shows ⛶ outside and ✕ inside fullscreen, hidden when not supported or when `display-mode` is `fullscreen`/`standalone`. (check: new `src/__tests__/FullscreenButton.spec.ts` with `useFullscreen` mocked: click calls `toggle`; icon follows `isFullscreen`; not rendered when `isSupported` is false; not rendered when `matchMedia('(display-mode: standalone)')` matches; `pnpm check` green)
- [ ] **7.** README: a "Party mode" section: add to the home screen (iOS: Share → Add to Home Screen; Android: Install app), open it once with Wi-Fi so everything is cached, and lock the tablet with Guided Access (iOS) or screen pinning (Android). (check: the section is in `README.md`; `pnpm format:check` green)
- [ ] **8.** Manual check, result recorded in the ticket. Desktop Chrome, `pnpm build && pnpm preview` on `localhost`: the corner button enters and leaves fullscreen; DevTools → Application shows the worker active and the 6 samples cached; switched Offline, a reload still shows the groovebox and PLAY gives sound. iPhone 13 with `pnpm dev:device`, Safari: no fullscreen button; no pinch zoom, no double-tap zoom, no bounce or pull-to-refresh, no text selection or long-press menu anywhere; the screen stays on for 2+ minutes with the groovebox open, and also after switching apps and back. Brave on the iPhone: the first double tap on a knob no longer zooms. Home-screen app on the iPhone: opens without Safari bars, with the GrooVueBox name and icon. (check: every item passes)
