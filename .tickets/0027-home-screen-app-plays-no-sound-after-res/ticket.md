---
id: 27
title: Home-screen app plays no sound after resuming or on silent
status: spec'd
created: 2026-12-20
updated: 2026-12-20
---
Two iOS problems with the home-screen app:

1. **No sound after leaving the app and coming back.** iOS pauses the `AudioContext` while the app is in the background. When the app comes back, WebKit often sets its state to `'interrupted'` (a state only Safari uses) rather than `'suspended'`.
   - `AudioEngine.start` (`src/audio/AudioEngine.ts:79`) only resumes the context when the state is `'suspended'`, so an `'interrupted'` context is never woken.
   - If the groove was playing when you left, `isPlaying` is still true when you return, so `play()` (`src/composables/useGroovebox.ts:137`) exits early and never calls `audioEngine.start()`. The UI says it's playing, but there is no sound.
   - Nothing reacts to the app coming back on screen. The only `visibilitychange` listener is `updateOnResume`.
   - iOS often only lets `resume()` work during a user tap, and some iOS versions have a bug where `resume()` doesn't work at all after an interruption.

2. **Sound only plays when the phone isn't on silent.** By default, iOS puts Web Audio in the "ambient" audio category, which obeys the silent switch. `<audio>` elements use the "playback" category, which ignores it.

Suggested fix:
- In `getOutput()`, set `navigator.audioSession.type = 'playback'` (Safari 17+) before `new AudioContext()`. Check first that `navigator.audioSession` exists.
- In `start()`, resume the context whenever `context.state !== 'running'`.
- When the app comes back on screen and the context isn't running, stop playback, so that the next tap on play starts cleanly and wakes the audio during the tap. (Chosen because it is simple and predictable.)
- Fallback: if `resume()` doesn't get the context running, close it and build a new output (samples are decoded without a context, so they can be kept; channels and the crusher need rebuilding).

Test: with `fakeWebAudio.ts`, `start` resumes an `'interrupted'` context. The audio session is set to playback before the context is created. A `visibilitychange` to visible while playing with a context that isn't running stops playback. Check the fallback by hand on an iPhone.

Source: diagnosis in this session. Line numbers refer to commit `87ae9d8`.
