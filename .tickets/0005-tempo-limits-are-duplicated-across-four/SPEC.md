# Tempo limits are duplicated across four files

## Goal

The tempo range (40-240) and default (90) are defined once, in `src/domain/tempo.ts`. The four files that repeated them use that constant. The app behaves exactly as before.

## Decisions

- New file `src/domain/tempo.ts` with `export const TEMPO = { default: 90, min: 40, max: 240 } as const`. The field names match `RangeParameter`.
- Tempo is not a sound parameter (see `GLOSSARY.md`), so `TEMPO` does not go in `sound-parameters.ts` and does not use `range()` or `RangeParameter`.
- No `step` in `TEMPO`; `:step="1"` stays in the components.
- `BpmCalculator.vue` uses `ref<number>(TEMPO.default)`. Without `<number>`, `as const` makes the ref's type `90` and assigning another tempo fails the type check.
- One new test for the limits in `setBpm`, written before the refactor. It uses literal numbers, not `TEMPO`, so it also catches an accidental change to the constant. No new component tests.

## Precedents to reuse

- `src/audio/Bitcrusher.ts` and `src/audio/TrackChannel.ts`: import the domain constant by its `@/domain/...ts` path and read values inline, such as `TRACK_PARAMETERS.filter.default`. No helper or local copies.
- `src/__tests__/useGroovebox.spec.ts`: open a groovebox with `openWith(savedGroovebox())`, then check `groovebox.state.value`.

## Out of scope

- Bringing a saved tempo back into range when a groovebox is opened.
- The values themselves, and the rounding in `setBpm`.
- The pitch knob's limits in `BpmCalculator.vue`.
- The hard-coded step count (ticket 9).

## Steps

- [x] **1.** In `src/__tests__/useGroovebox.spec.ts`, add a test that `setBpm(10)` gives a tempo of 40 and `setBpm(500)` gives 240. It passes on the current code. (check: `pnpm test:unit --run src/__tests__/useGroovebox.spec.ts`)
- [x] **2.** Add `src/domain/tempo.ts` and use `TEMPO` in `src/domain/create.ts` and in `setBpm` in `src/composables/useGroovebox.ts`. (check: `! grep -nE "\b(40|90|240)\b" src/domain/create.ts src/composables/useGroovebox.ts && pnpm check`)
- [x] **3.** Use `TEMPO` for the tempo knobs in `src/components/Groovebox/Global.vue` and `src/components/BpmCalculator.vue`, and for the calculator's initial BPM. (check: `! grep -nE "(min|max|default-value)=\"(40|90|240)\"|ref\(90\)" src/components/Groovebox/Global.vue src/components/BpmCalculator.vue && pnpm check && pnpm build`)
