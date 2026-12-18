---
id: 15
title: Control the compressor's make-up gain with a knob
status: spec'd
created: 2026-12-17
updated: 2026-12-18
---
The browser's compressor always adds automatic make-up gain, based on the threshold, ratio and knee. It has no setting for it. At -40 dB and 9x that is about 11 dB, so more compression also means louder, and you can't hear the compression by itself.

Cancel the automatic gain and add a make-up knob, as on most hardware and plugin compressors. At 0 dB you hear only the compression, and you choose how much louder to make it.

Idea: a `GainNode` right after the compressor in `src/audio/AudioEngine.ts`, set to the knob's value minus the automatic gain. `makeupGainDb` in `src/audio/compression.ts` (ticket 14) already calculates the automatic gain. In Firefox the gain reduction line returned to 0 dB between kicks at -40 dB and 9x, which suggests that the calculation is right. Chrome and Safari have not been checked.

The display has to follow: the "after" wave is measured after the new gain, and the curve and the gain reduction line use the knob's value instead of the automatic gain.

To decide in the spec:
- Where the knob goes. The COMP page already uses all 4 knobs: a second page (COMP I and COMP II, like Sound I and Sound II), or replace one.
- The range, step and default of the knob.
- What happens to saved grooves. Starting the knob at their current automatic gain would keep their sound the same. Without that, they get quieter: 0.6 dB at the default settings, about 11 dB at -40 dB and 9x.
- How to prevent a jump in level while turning threshold or ratio, when the automatic gain and the correction change at the same time.

Out of scope: our own compressor instead of the browser's.

Depends on ticket 14, which must be merged first. Source: follow-up to ticket 14, which ruled out changes to the sound.
