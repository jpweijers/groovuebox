# Home-screen app plays no sound after resuming or on silent

## Goal
On an iPhone home-screen app, the groovebox plays sound with the silent switch on, and after leaving the app and coming back, one tap on play brings the sound back. Today the UI keeps saying it's playing while nothing is heard, and tapping play does nothing.

## Decisions
- Web Audio uses the "playback" audio session (`navigator.audioSession.type = 'playback'`), set before the `AudioContext` is created. Where `navigator.audioSession` doesn't exist (anything but Safari 17+), nothing happens.
- `AudioEngine.start` resumes the context whenever its state isn't `'running'`. That covers WebKit's `'interrupted'` as well as `'suspended'`.
- The engine gets an `isRunning` getter (false before the first `start`), so callers never read the context's state.
- When the page becomes visible while `isPlaying` is true and the engine isn't running, the groovebox calls its normal `stop()`. The next tap on play goes through `start()` and resumes the context during the tap.
- When the page becomes hidden while `isPlaying` is true, the groovebox calls its normal `stop()`. With the "playback" audio session, iOS keeps the audio running in the background, but slows the scheduler's timer down so far that it plays one hit per tick. This applies everywhere, also when switching tabs on desktop: no browser detection.
- No rebuild fallback. If the manual check shows that `resume()` doesn't bring the sound back, that's a new ticket.
- The manual check uses `pnpm build && pnpm preview:device`, not a Cloudflare deploy. If neither the home-screen icon nor the Safari tab gives a clear result, a Workers Builds preview version of the pushed branch is the fallback.

## Precedents to reuse
- The module-level `watch` in `src/composables/useGroovebox.ts`: register the `visibilitychange` listener once at module level next to it, not inside `useGroovebox()`.
- `stop()` in `useGroovebox.ts`: reuse it as is; don't add a second way to stop.
- `src/__tests__/fakeWebAudio.ts`: extend `FakeAudioContext` (`resume()` sets `state = 'running'`); stub globals with `vi.stubGlobal`, as `installFakeWebAudio` does.
- `src/__tests__/updateOnResume.spec.ts`: how a `visibilitychange` is fired in tests.
- `env.d.ts`: where the missing `navigator.audioSession` type is declared.

## Out of scope
- Closing and rebuilding the `AudioContext` when `resume()` fails.
- Picking up playing again by itself when the app comes back.
- Workarounds for iOS older than 17 (silent looped `<audio>` element).
- Any change to `updateOnResume`.

## Steps

- [x] **1.** `FakeAudioContext.resume()` sets `state` to `'running'`. `AudioEngine.start` resumes any context that isn't `'running'`. `AudioEngine` gets `isRunning` (false before `start`, otherwise `context.state === 'running'`). (check: `AudioEngine.spec.ts`: starting with an `'interrupted'` context and with a `'suspended'` context leaves it running; `isRunning` is false before `start` and follows the context's state after; `pnpm test`, `pnpm type-check`)
- [x] **2.** Declare `navigator.audioSession` in `env.d.ts`. In `getOutput()`, set `navigator.audioSession.type = 'playback'` before `new AudioContext()` when it exists. Remove "turn the iPhone's silent switch off" from the README's "Run on a phone or tablet" section. (check: `AudioEngine.spec.ts`: with a stubbed `audioSession`, its type is `'playback'` by the time the first `FakeAudioContext` is constructed; without `audioSession`, `start` still works; `pnpm test`, `pnpm type-check`)
- [x] **3.** Module-level `visibilitychange` listener in `useGroovebox.ts`: when visible, playing, and `!audioEngine.isRunning`, call `stop()`. (check: `useGroovebox.spec.ts` under "while playing": an interrupted context plus a visible event stops playback and clears the current hits; a running context keeps playing; a hidden event does nothing; after the stop, `play()` resumes the context and plays hits again; `pnpm test`)
- [x] **4.** The module-level `visibilitychange` listener in `useGroovebox.ts` also calls `stop()` when the page becomes hidden while playing. (check: `useGroovebox.spec.ts` under "while playing" → "when the app comes back on screen" (rename it to "when the app goes off and on screen"): a hidden event stops playback and clears the current hits; the test "does nothing when the app goes off screen" is replaced by this one; a hidden event while stopped changes nothing; `pnpm test`)
- [x] **5.** Manual check on an iPhone: run `pnpm build && pnpm preview:device`, open the Network address in Safari, accept the certificate, and add it to the home screen (if the icon won't open because of the certificate, do the checks in the Safari tab and switch apps instead of going to the home screen). With the silent switch on, play gives sound. Play → home screen → the sound stops; back shows stopped, and one tap on play gives sound again. (check: you confirm on the phone; if the sound doesn't come back, open the rebuild ticket)
