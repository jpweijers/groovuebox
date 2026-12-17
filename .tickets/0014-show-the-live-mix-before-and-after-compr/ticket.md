---
id: 14
title: Show the live mix before and after compression on the COMP page
status: spec'd
created: 2026-12-17
updated: 2026-12-17
---
The COMP page shows the compression curve (ticket 12), but not what the compressor does to the sound while you play. Attack and release are therefore not visible at all. Split the display: a small compression curve on the left, and on the right a live, scrolling wave of the whole mix, with the level before compression dimmed and the level after compression bright on top.

The compressor sits on the master and reacts to all tracks together, so this shows the mix and not the selected track. With a track soloed, you see only that track being compressed.

Idea: one `AnalyserNode` before and one after the compressor in `src/audio/AudioEngine.ts`. They only listen, so the sound does not change.

To decide in the spec:
- How wide the curve and the wave are, and how much time the wave shows.
- What the wave shows when the groovebox is stopped, and whether it keeps running while echoes and reverb ring out.
- How to handle the browser's automatic make-up gain, which can make the output look louder than the input.
- Whether the small delay of the compressor has to be corrected, so that before and after line up.

Out of scope: a live wave of only the selected track after compression. That signal does not exist separately.

Source: follow-up to ticket 12, which left a live level out of scope.
