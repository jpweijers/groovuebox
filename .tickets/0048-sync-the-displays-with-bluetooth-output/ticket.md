---
id: 48
title: Sync the displays with Bluetooth output latency
status: spec'd
created: 2026-12-23
updated: 2026-12-23
---
Show the step light and hit display delayed by the Bluetooth output latency.

On a Bluetooth speaker the displays run ahead of the sound, because the app doesn't account for output latency: `scheduleVisual` in `src/audio/SequenceScheduler.ts` shows a step or hit when the audio clock reaches it, not when it is heard. The mix display has the same problem, as `readMix` in `src/audio/AudioEngine.ts` measures the sound before it goes out to the speaker.

Idea: delay the step light, hit displays and mix display by `AudioContext.outputLatency`, read continuously so that it adapts when a speaker connects or disconnects. Only if the reported latency proves unreliable: a manual "audio delay" setting.

The Bluetooth delay itself can't be reduced from the app, so play, mutes and knob turns stay late. Needs checking on a real device with a Bluetooth speaker.
