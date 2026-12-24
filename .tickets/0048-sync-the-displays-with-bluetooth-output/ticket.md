---
id: 48
title: Sync the displays with Bluetooth output latency
status: done
created: 2026-12-23
updated: 2026-12-24
---
Show the step light and hit display delayed by the Bluetooth output latency.

On a Bluetooth speaker the displays run ahead of the sound, because the app doesn't account for output latency: `scheduleVisual` in `src/audio/SequenceScheduler.ts` shows a step or hit when the audio clock reaches it, not when it is heard. The mix display has the same problem, as `readMix` in `src/audio/AudioEngine.ts` measures the sound before it goes out to the speaker.

Idea: delay the step light, hit displays and mix display by `AudioContext.outputLatency`, read continuously so that it adapts when a speaker connects or disconnects. Only if the reported latency proves unreliable: a manual "audio delay" setting.

The Bluetooth delay itself can't be reduced from the app, so play, mutes and knob turns stay late. Needs checking on a real device with a Bluetooth speaker.

## Result of the manual check (step 3)

Checked on an iPhone with Safari, on a preview build with steps 1 and 2.

- Over Bluetooth: the visuals are in sync with the sound.
- On the built-in speaker: the visuals are in sync too.
- Playing effects in time stays hard over Bluetooth, because of the latency (out of scope).

Not tested:

- The Android tablet with Chrome.
- The `outputLatency` the browser reports: it was not read, on either output.
- Connecting or disconnecting the speaker during playback.
