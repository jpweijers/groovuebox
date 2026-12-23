---
id: 45
title: "Varispeed: loops, bass, chord and FX follow the tempo, like a turntable"
status: done
created: 2026-12-23
updated: 2026-12-23
---
Loops play at their own speed, whatever the tempo. Faster than the preset's tempo, the next restart cuts off their end; slower, there is a silence before it. Either way a loop drifts off the drums at once, so turning the tempo knob at a party breaks the groove instead of being fun.

Let the bass, chord and FX tracks, and any other track that plays a loop, speed up and slow down with the tempo, and their pitch with it, like a turntable's pitch slider. The other drums and perc keep their pitch.

**How it can work:**
- The speed is `tempo / tempo of the current preset`, on top of the PITCH knob. No tempo per sample is needed: measured on 2026-12-23, the long loops fill 4, 8 or 16 bars at their preset's tempo, including the pitched-down ones of Drill and Trip-Hop. Exception: the Drum & Bass atmosphere (about 8.5 bars), which is a texture. At the preset's own tempo everything sounds as it does now.
- Bass, chord and FX shift by the same amount, or the bass and chords clash with the loop.
- **A loop can be on any track, so track type alone doesn't decide who follows.** Christmas has a four-bar sleigh bell loop on T05 (perc), next to its loops on chord and FX. Suggestion: bass, chord and FX always follow, and a preset can mark another track as a loop. The BARS knob can't tell: players turn it, and it says how often a track plays, not whether its sample is a loop. The sample's length can't either: the Blues shaker and the Drum & Bass ride on perc ring for more than a bar but are single hits.
- A loop that is already sounding has to follow the knob. Hits are scheduled ahead, at the tempo of that moment, so changing the speed at each step's scheduled time keeps the loop in step with the drums. Changing it straight away would let it drift.
- It only changes `playbackRate`, so it should cost next to nothing on the audio thread, which matters on Android (tickets 28, 29 and 30).

**Try it by ear first.** Whether this is fun can only be judged on a tablet with a hand on the knob. Start with a rough version on a branch, and only finish it if it is. Try Christmas too: its three loops have to stay together.

To decide in the spec:
- The extremes. The tempo goes from 40 to 240, so Boom Bap (77) at 240 plays 3.1 times as fast, almost 20 semitones up. Keep that as the joke, or switch loops to half or double speed beyond about 1.4 times, which keeps them within about 6 semitones but makes a jump while turning.
- Always on, or a switch. Without one, a tempo change always changes the key.
- Where the loop mark lives, and whether existing saved grooves get it: from the current preset, or saved with the track.
- Whether the waveform and its playhead on the display follow the speed. They use PITCH now, and `CurrentHit` keeps the pitch from the start of the hit.
- What happens to a loop that is sounding when another preset is picked, because the tempo it is measured against changes too.

Out of scope: time-stretching that keeps the pitch, cutting loops into slices, and a tempo per sample.

Considered (2026-12-23): real time-stretching keeps the key, but costs the most on the audio thread and is less playful. Slices per step keep the pitch too, but sound choppy when slowed down.

Touches the same code as the envelope ticket (43): `TrackChannel.play` and the waveform.

**Tried by ear (step 4, 2026-12-23):** "its fun and it works", said Jean-Paul after the try-out. Device and separate checks not noted. So the rest gets built.
