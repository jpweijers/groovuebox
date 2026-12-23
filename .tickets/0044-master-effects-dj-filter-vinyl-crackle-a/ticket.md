---
id: 44
title: "Master effects: DJ filter, vinyl crackle and tape wobble"
status: spec'd
created: 2026-12-23
updated: 2026-12-23
---
Apart from the compressor and the shared reverb, there are no effects on the whole mix. Add three, each with one knob:

- **DJ filter:** left takes away the highs, right takes away the lows, the middle does nothing.
- **Vinyl crackle:** a loop of noise and pops under the groove, only while playing.
- **Tape wobble:** a slow drift in pitch.

They are saved with the groove and presets can set them, for example crackle in trip-hop and boom bap.

Android has little audio headroom (tickets 28, 29 and 30), so an effect at neutral must cost nothing on the audio thread, and switching it in or out must not click.

Considered and left out (2026-12-23): saturation on the mix, which overlaps with DRIVE per track, and a sidechain pump.

Depends on the envelope ticket, which changes the pages first.
