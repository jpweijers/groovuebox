---
id: 43
title: "Envelope per track: attack, hold and decay"
status: done
created: 2026-12-23
updated: 2026-12-23
---
Every hit has a fixed 2 ms attack (`ATTACK_SECONDS` in `src/audio/TrackChannel.ts`) and only its DECAY can be set. So a sound can't fade in, and it can't stay at full level for a while before it fades.

Add ATTACK and HOLD next to DECAY, on a page of their own. This suits one-shot samples: up in ATTACK, at full level for HOLD, then down in DECAY.

**Why not a full ADSR (decided on 2026-12-23):** steps have no length, so there is no moment at which the sustain ends and the release starts. That needs a note length per step or track, and five knobs. Holding and then fading does the same as an ADSR with sustain at 100%. What it can't do is drop to a lower level and stay there.

The display calculates the envelope itself, in an exact and an approximate version (`src/audio/waveform.ts`), so both have to follow.

Built before the master effects ticket, which adds its knobs to the pages as this ticket leaves them.

**Check by hand (step 4, 2026-12-23):** Jean-Paul reported all four points OK, with the page buttons in two rows of 4: the buttons, knobs and steps are usable, a long attack fades in, HOLD is audible on a bass and a chord, and nothing clicks while the knobs turn. The devices weren't named.
