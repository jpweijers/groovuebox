---
id: 47
title: "Performance buttons: FILL, REPEAT, THROW and TAPE"
status: done
created: 2026-12-23
updated: 2026-12-23
---
You can change the groove, but there is little to play with your hands. Add four buttons that do something for as long as you hold them. Let go, and the groove carries on, still on the beat.

- **FILL:** a drum fill over the groove, such as a snare roll and extra hats. For just before a preset change or the return of the kick.
- **REPEAT:** loops the last bit of the groove, to build tension. The groove keeps counting underneath.
- **THROW:** sends the sound into an echo in time with the tempo. After you let go, the echoes ring out while the groove plays on.
- **TAPE:** everything slows down and drops in pitch until it is silent, like a finger on a record. Let go, and the groove drops back in on the beat.

**Where:** at the bottom of the Tracks panel, under Mute and Solo, in two rows of two: FILL and REPEAT, then THROW and TAPE. Measured on a screenshot at 1280 × 800, about 100 px is free there, just enough for two rows of normal buttons, so the device doesn't grow. One hand holds a button while the other turns a knob, and it is far from Clear All and Reset. The buttons act on the whole mix while the panel is about single tracks, so set them apart, for example in amber with some space above. TAPE isn't called STOP, because Global already has a STOP.

**How it can work:**
- **The button:** `HardwareButton`'s `hold` only acts after a delay. This needs a mode that is on at once when pressed, and off when let go or when the touch is interrupted. It stays on when the finger slides off a little. An effect must never get stuck on, also when the app goes to the background.
- **FILL and REPEAT** change which hits play, so they belong in the scheduler and cost little extra audio work. They must not change the saved steps.
- **THROW** needs one shared delay, wired out when idle and only after its echoes have died away, like the delay in `TrackChannel`.
- **TAPE** has to bend the pitch of everything that is sounding, and it touches the same playback speed as varispeed (ticket 45). Build it after that ticket.

Android has little audio headroom (tickets 28, 29 and 30), so none of the four may cost audio work when not in use.

**Order:** the button and FILL, then REPEAT, then THROW, then TAPE. Try each on a tablet before building the next: whether it is fun can only be judged by hand.

To decide in the spec:
- FILL: one fill for all genres or one per preset, and what it does to tracks that are muted.
- REPEAT: the length of the loop, fixed or to choose, and whether it starts at once or on the next step. Also what long loops on bass, chord and FX do, because repeating steps alone doesn't repeat a sample that is already sounding.
- THROW: the whole mix or only the selected track, and the echo's time and feedback.
- TAPE: how long the slowdown takes, whether echoes and reverb slow down too, and whether you come back on the next beat or the next bar.
- What happens when several buttons are held at once, or when Stop or another preset is pressed while holding one.
- Whether the buttons do anything while the groove is stopped.
- What the step lights and the display show during REPEAT and TAPE.

Out of scope: latching a button, recording what you play with them, and saving their state with the groove.

**Result of step 2 (2026-12-23):** the user tried FILL on a tablet, all fine:

- FILL is easy to hold while turning a knob.
- It sounds right in Boom Bap, House, Drill and Christmas.
- The panel fits on the screen. A desktop screenshot at 1280 × 800 also shows that it fits, with the device no taller than before.

The pattern stays as it was built: snare `----o---o-o-ooxx`, closed hat `oooooooooooooooo`.

**Result of step 3 (2026-12-23):** the user was asked to try REPEAT on a tablet and to check the points below, and answered "all fine":

- It catches the right bit, and the groove drops back in on the beat.
- An eighth feels right, in a slow preset like Boom Bap and a fast one like Drum & Bass.
- Repeating two empty steps, where you only hear what is still ringing, is acceptable.
- Long loops that keep playing under the repeat sound good.
- FILL and REPEAT held together sound like a build-up.
- A tap shorter than one step can do nothing. That is acceptable.

**Result of step 4 (2026-12-23):** the user tried THROW on a tablet, all fine: the echoes, their loudness and the absence of clicks. It stays on the selected track, and doesn't become an echo on more tracks: "it's good like this".

**Result of step 5 (2026-12-23):** the user was asked to try TAPE on a tablet and to check the points below, and answered "all good":

- Two beats feels right for the slowdown, in a slow preset like Boom Bap and a fast one like Drum & Bass.
- The groove drops back in on the next beat with the full kick, also in House, whose kick is early.
- A short tap goes silent straight away and comes back on the beat. Pressing again before that keeps it silent.
- After Stop while holding TAPE, Play starts with sound, and TAPE needs a new press.
- All four buttons fit in two rows under Mute and Solo.
- No dropouts with TAPE on top of a full groove.

Also rendered offline in Chrome with a 440 Hz tone, at 120 and 40 BPM: the pitch falls evenly to silence in two quarter notes, and there is no jump in the sound at the press, at letting go early, at the standstill or at the return.

**Result of step 7 (2026-12-23):** the user was asked to check the points below on headphones and on an Android device with 8 tracks playing, and answered "all fine":

- No clicks when pressing or letting go of any of the four buttons, also on bass and long loops.
- The echo of THROW and the slowdown of TAPE sound right.
- No dropouts with each button, and none with all four held at once.
- No button gets stuck after switching to another app and back.

Nothing was tuned: the values stay as they were built. The result is recorded here and not in the commit message, because the tracker writes that message itself.
