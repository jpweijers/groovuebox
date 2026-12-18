---
id: 20
title: One tap back to a good starting groove
status: spec'd
created: 2026-12-18
updated: 2026-12-18
---
At a party somebody will clear every step, turn everything quiet or crush it into noise. The next person must be able to get back to something that sounds good with one tap.

The groove is saved in localStorage under `groovebox` (`src/composables/useGroovebox.ts`), so a reload brings back the wrecked groove, not a good one.

To decide in the spec:
- What "good" is: the built-in default state, a fixed party groove, or a groove the host saves before the party ("make this the reset groove").
- Where the button goes and how to stop it being tapped by accident, for example hold for a second.
- What is reset: steps, sounds, mixer, compressor, tempo. Whether playback keeps running during the reset.
- Possibly an undo for the reset itself.

Out of scope: several saved slots or patterns, hiding controls from guests.

Depends on: the layout ticket, so the button has a place on the phone and tablet layout. Source: the tablet/party request.
