# Waves show more detail with more bars

## Goal

The waveform on the display has twice the detail: 128 bars instead of 64, still readable as separate LCD bars.

## Decisions

- 128 bars, with a 1px gap instead of 2px, so the gaps take up about as much of the width as before.
- The number stays fixed. It does not depend on the width of the display.
- Everything else from ticket 11 stays the same: the bars fill the width, a bar is the highest peak in its slice of time, and hits sweep from left to right.

## Precedents to reuse

- `BAR_COUNT` in `src/audio/waveform.ts`: the only place in `src` outside the tests that sets the number. `useWaveform.ts` already follows it.
- `waveform.spec.ts` already imports `BAR_COUNT`. Do the same in `Parameters.spec.ts`, and express bar positions as a share of `BAR_COUNT` instead of fixed numbers.

## Out of scope

- The compression curve on the COMP page.
- Changing how bar heights are calculated, or scaling them up per sample.
- A setting for the number of bars, or zooming.

## Steps

- [x] **1.** Set `BAR_COUNT` to 128 and the gap in `HardwareDisplay.vue` to 1px. Update the tests that assume 64 bars, with one test that states the number 128 literally. (check: `waveform.spec.ts` and `Parameters.spec.ts` expect 128 bars, and the sweep is still half bright halfway through the sample; then `pnpm check`. By eye: the bars are separate and fill the display)
