---
id: 49
title: A landscape layout of its own for the iPhone
status: done
created: 2026-12-24
updated: 2026-12-24
---
On an iPhone in landscape the 1180px device is scaled down as a whole, to 0.49 on an iPhone 13 from the home screen. Steps are then 27 × 28 px, track buttons 20 × 21, knobs 30 × 32, and the smallest labels 3.9px. That is too small to play. The iPhone is now a device to really play on, no longer only for testing, so this replaces ticket 18's decision to use one layout everywhere.

Wanted: a separate layout for a phone in landscape. Tablet, desktop and portrait keep the current design. The sound engine and the state don't change.

Agreed with the user, and tried in the prototype:
- The wood stays: a panel on each side, in the strips iOS keeps free for the notch. At least 12px wide on a phone without a notch.
- The metal face fills everything between the wood. No header, screws or section frames.
- Always visible: a top bar (Play, Stop, preset, tempo, Sound/Perform, menu), the 8 tracks in two columns on the left, and all 16 steps in one row.
- The middle switches between Sound (display, 4 knobs, 8 page buttons in one row) and Perform (large FILL, REPEAT, THROW and TAPE pads, mute, solo, DJ filter). Perform also shows the number, sample name and live waveform of the selected track, because mute, solo and THROW work on it.
- Clear All and Reset are in the menu, and still need a hold.
- The value of the knob being turned shows large in the display.
- The steps are clearly in groups of 4: more space between the groups, and a numbered bracket (01 to 04) under each, as small and grey as on the original. A small light on the first step of each beat was not enough.

Prototype: worktree branch `prototype/iphone-layout`, `src/components/Groovebox/PhonePrototype.vue`. It is throwaway: it has no tests and restyles `Parameters.vue` from the outside with `:deep()`. Build the real version from it, don't merge it.

To decide in the spec:
- How `Parameters.vue` and the logic in `Tracks.vue` and `Global.vue` are shared between the two layouts without duplication.
- How the layout is chosen. The prototype uses `(orientation: landscape) and (max-height: 500px)`.
- How Sound and Perform share one waveform. In the prototype each has its own `useWaveform`, and the hidden Sound display keeps computing. The strip in Perform shows half the bars, because all 254 don't fit.
- The tempo control. The prototype puts an invisible knob over the tempo number.
- What the trial on a real iPhone shows: switching between Sound and Perform while playing, the wood around the notch, the brackets next to the home indicator, and the size of the steps.

Out of scope: a portrait layout, and changes to the tablet and desktop design.

## Result of the check by hand (step 9)

Checked by the user on 2026-12-24, with the build of commit `04aedf3` through `pnpm preview:device`: it passes. No follow-up tickets.

The list that was checked: on the iPhone, in Safari and from the home screen, the fit, the wood around the notch, the brackets next to the home bar, switching between Sound and Perform, the waveform sweep, setting the tempo, FILL held while the DJ filter turns, Mute and Solo by a second finger, and turning to portrait and back while playing. On a tablet or at 1280 × 800, that the original looks the same as before; in Chrome at 1280 × 800 its screenshots were also byte-identical to those from before this ticket.
