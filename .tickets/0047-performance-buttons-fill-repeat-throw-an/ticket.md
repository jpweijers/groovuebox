---
id: 47
title: "Performance buttons: FILL, REPEAT, THROW and TAPE"
status: spec'd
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
