# Remove unused code in useGroovebox and HardwareEncoder

## Goal

`useGroovebox` only returns functions that something calls, and `HardwareEncoder` only declares props that do something. The groovebox looks, sounds and behaves exactly as before.

## Decisions

- Delete `setTrackChokeGroup`, `clearTrackSequence` and `resetTrackVelocities`. No planned feature needs them; they can be added again if one does.
- Also remove the `ChokeGroup` type import from `useGroovebox.ts`, which only `setTrackChokeGroup` used.
- Delete the `label`, `formatValue` and `size` props from `HardwareEncoder`, with their defaults. No caller passes them. The knob's size stays fixed in the CSS, as it is now.
- Keep `knobStyle`, which still sets `--knob-angle`.
- No new tests: no behaviour changes. The greps fail before each step and pass after it; the existing tests guard the behaviour.

## Precedents to reuse

- Ticket 3, step 2 (commit `baf1ad2`): removed the unused `change` event from `HardwareEncoder.vue`, checked with a negated grep plus `pnpm check`.
- `src/__tests__/useGroovebox.spec.ts`: "cuts off a ringing sample in the same choke group" already covers the hi-hats choking each other.
- `src/__tests__/Global.spec.ts` and `src/__tests__/Parameters.spec.ts` already cover the knobs.

## Out of scope

- How choke groups work, and the hi-hats' group in `src/domain/create.ts`.
- The unused named values in `src/domain/choke-groups.enum.ts`.
- The knob's styling, and how dragging, cancelling or resetting it works.
- Exposing `selectedTrack` from `useGroovebox` (ticket 8).

## Steps

- [x] **1.** In `src/composables/useGroovebox.ts`, delete `setTrackChokeGroup`, `clearTrackSequence` and `resetTrackVelocities`, their entries in the returned object, and the `ChokeGroup` import. (check: `! grep -nE "setTrackChokeGroup|clearTrackSequence|resetTrackVelocities|ChokeGroup" src/composables/useGroovebox.ts && pnpm check`)
- [x] **2.** In `src/components/Hardware/HardwareEncoder.vue`, delete the props `label`, `formatValue` and `size`, the defaults for `formatValue` and `size`, the `--knob-size` line in `knobStyle`, and the commented-out template. (check: `! grep -nE "label\?:|formatValue|size|<!--" src/components/Hardware/HardwareEncoder.vue && pnpm check && pnpm build`)
