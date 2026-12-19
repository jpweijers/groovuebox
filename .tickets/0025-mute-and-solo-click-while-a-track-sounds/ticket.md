---
id: 25
title: Mute and solo click while a track sounds
status: open
created: 2026-12-19
updated: 2026-12-19
---
`TrackChannel.update` (`src/audio/TrackChannel.ts:131`) sets the mute gain directly: `this.mute.gain.value = muteGain`. The level jumps between 0 and 1 in one sample, which clicks when a track (or its reverb and delay tail) is sounding while you mute, unmute, solo or unsolo it.

Suggested fix: use the existing `glide()` helper, like the other parameters. Keep the check that only touches the gain when muting changed, but compare against the last applied value rather than `gain.value`, since during a glide `gain.value` is somewhere in between.

Test: with `fakeWebAudio.ts`, muting and unmuting schedules a glide instead of setting `value`, and calling `update` again without a change schedules nothing.

Source: research on clicks in this session. Line numbers refer to commit `182071b`.
