# Tempo is set twice when a drag ends

## Goal

Turning or double-clicking the tempo knob sets the tempo through `update:modelValue` only. `HardwareEncoder` no longer emits a `change` event.

## Decisions

- Remove the `change` handler in `Global.vue`. `update:modelValue` has always sent the same value already, for both a drag and a double-click reset.
- Also remove the `change` event from `HardwareEncoder`, because `Global.vue` was its only listener.
- Add one small test file for the tempo knob. It also passes on the old code, because the double call was harmless. It guards against breaking the knob; the greps are what fail before the change.

## Precedents to reuse

- `src/components/Groovebox/Parameters.vue`: listens to `HardwareEncoder` with `@update:model-value` only.
- `src/__tests__/Parameters.spec.ts`: `vi.resetModules()`, `installFakeWebAudio()` and `installFakeStorage()` in `beforeEach`, `vi.unstubAllGlobals()` in `afterEach`, and dynamic imports before `mount`.

## Out of scope

- The other unused code in `HardwareEncoder.vue`: `label`, `formatValue`, `size` and the commented-out template (ticket 7).
- The duplicated tempo limits (ticket 5).
- Any change to how dragging, cancelling or resetting the knob works.

## Steps

- [x] **1.** Add `src/__tests__/Global.spec.ts` and remove the `@change` handler at `src/components/Groovebox/Global.vue:20`. The test mounts `Global.vue` and dispatches real `PointerEvent`s on `.knob`. jsdom has no pointer capture, so stub `setPointerCapture`, `hasPointerCapture` and `releasePointerCapture` on the knob element. Cases: dragging up 25px changes the tempo from 90 to 130 and it is still 130 after release; a double-click then returns it to 90. (check: `! grep -rn "@change=" src && pnpm vitest --run src/__tests__/Global.spec.ts && pnpm check`)
- [x] **2.** In `src/components/Hardware/HardwareEncoder.vue`, remove the `change` emit, `commitValue()` and both calls to it, including the `if (moved)` block in `finishDrag` that is then empty. Keep `moved`, which `moveDrag` still uses. (check: `! grep -nE "commitValue|'change'|change:" src/components/Hardware/HardwareEncoder.vue && pnpm vitest --run src/__tests__/Global.spec.ts && pnpm check`)
