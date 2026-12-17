---
id: 11
title: Show the sample's real waveform on the display
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
The display shows a fixed decorative shape (the hard-coded `wave` list in `src/components/Groovebox/Parameters.vue`, drawn by `src/components/Hardware/HardwareDisplay.vue`), the same for every track. Replace it with the real waveform of the selected track's sample.

- Draw the waveform from the selected track's sample.
- Animate it while the groovebox is playing.
- The effects reshape the waveform.

To decide in the spec: what the global (COMP) page shows, where the bars are empty today, and which effects reshape the waveform and how.

Source: split off from ticket 10 during its spec interview.
