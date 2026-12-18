# Fit the groovebox on a landscape screen, from iPhone 13 to tablet

## Goal
The whole groovebox fits the visible screen without scrolling, from an iPhone 13 in landscape (844 × 390, minus the Safari bars) up to a tablet (1280 × 800) and desktop, and looks the same everywhere. The device is drawn at one fixed design size and scaled as a whole to fit the space available. The phone is only for testing: small controls and tiny labels there are accepted.

## Decisions
- **One layout, scaled as a whole**: no separate phone or tablet layouts, no `clamp()` or container queries in the components. The device has a fixed design width of 1180px (no longer `min(1180px, 96vw)`) and its natural height comes from its content. `transform: scale(s)` makes it fit, with `s = min(1, available width / natural width, available height / natural height)`. It is never scaled up.
- **Measuring**: `useElementSize` from `@vueuse/core` measures the content box of the scene (the space inside its padding) and the natural size of the unscaled device. Safe areas and the Safari bars are then included automatically. Before the first measurement, or with a size of 0 (jsdom), `s = 1`.
- **No overflow from the transform**: a wrapper gets the scaled size (`natural × s`) as its width and height. The device inside it has `transform-origin: top left`. The scene is centred and `overflow: hidden`, so the transformed device's unscaled layout box never creates scrollbars.
- **Scene**: `height: 100dvh` instead of `min-height: 100vh`, padding `max(12px, env(safe-area-inset-*))` on every side instead of 64px. The background runs edge to edge.
- **Face**: `min-height: 620px` goes away. The height comes from the content.
- **Kept**: wood sides, header and screws stay unchanged; they're part of the picture.
- **BPM calculator**: removed from `App.vue`, and `BpmCalculator.vue` is deleted (nothing else uses it).
- **Portrait**: no separate treatment. The device simply scales down further.
- **Safe areas**: `viewport-fit=cover` in the viewport meta tag in `index.html`. Ticket 19 later adds its zoom settings to the same tag.
- **Desktop**: at 1180px wide or more and enough height, `s = 1`, so the look stays the same. Only the outer spacing gets smaller.

## Precedents to reuse
- Pure function plus a thin composable: `src/audio/waveform.ts` with `src/composables/useWaveform.ts`. Here: `fitScale` and `useFitScale` in `src/composables/useFitScale.ts`.
- `@vueuse/core` is already a dependency. Use its `useElementSize` instead of your own `ResizeObserver`.
- Component tests with `mount` from `@vue/test-utils`, as in `src/__tests__/HardwareButton.spec.ts`.

## Out of scope
- Separate layouts or views per screen size, including a real portrait layout or a "turn your device" message.
- Larger touch targets on the phone.
- Fullscreen, wake lock, zoom blocking and the rest of the viewport meta tag (ticket 19).
- A check on a real Android tablet: Chrome DevTools at 1280 × 800 is enough for now.

## Steps

- [x] **1.** Remove `BpmCalculator` from `App.vue` and delete `src/components/BpmCalculator.vue`. (check: `App.spec.ts` gets a test that the page has no "Tools" `<details>` and no "BPM Calculator"; `pnpm check` green)
- [x] **2.** Pure function `fitScale(available, natural)` in `src/composables/useFitScale.ts`. (check: new `src/__tests__/useFitScale.spec.ts`: room enough → 1 and never larger; height limits it (e.g. 844×340 for 1180×640 → 340/640); width limits it; any size of 0 → 1)
- [x] **3.** `useFitScale(sceneRef, deviceRef)` in the same file, using `useElementSize` on both, returning `scale` and the scaled `width`/`height`. (check: test in `useFitScale.spec.ts` with `@vueuse/core`'s `useElementSize` mocked: given sizes → right scale and scaled size; 0 sizes → scale 1)
- [x] **4.** `HardwareDevice.vue`: fixed width of 1180px, no face `min-height`, scene `100dvh` + `overflow: hidden` + padding `max(12px, env(safe-area-inset-*))`, wrapper with scaled width/height, device with `transform: scale(s)` and `transform-origin: top left` from `useFitScale`. (check: new `src/__tests__/HardwareDevice.spec.ts` with `useFitScale` mocked to 0.5: device has `transform: scale(0.5)`, wrapper has the scaled width and height; without the mock in jsdom: `scale(1)`; `pnpm check` green)
- [x] **5.** Add `viewport-fit=cover` to the viewport meta in `index.html`. (check: `grep -q 'viewport-fit=cover' index.html`; `pnpm build` green)
- [x] **6.** Manual check with `pnpm dev:device`, and record the result in the ticket. iPhone 13 Safari landscape: everything visible without scrolling, nothing under the notch, background edge to edge; a knob drag, step tap, step drag and Play still work. iPhone portrait: small but everything visible, no scrolling. Chrome DevTools at 1280 × 800: fits without scrolling, barely scaled down. Desktop at 1180 or wider: looks the same as before, except for the outer spacing. (check: every item passes)
