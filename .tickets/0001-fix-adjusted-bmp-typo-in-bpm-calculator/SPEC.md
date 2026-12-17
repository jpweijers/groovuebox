# Fix "Adjusted BMP" typo in BPM calculator

## Goal

The BPM calculator's output label reads "Adjusted BPM" instead of "Adjusted BMP".

## Decisions

- No new test: the BPM calculator is a temporary tool. A grep and the existing checks are enough.
- Only the label text changes. Calculation, layout and styling stay as they are.

## Precedents to reuse

- The correct spelling already used in the same template: `BPM Calculator` and `BPM: {{ bpm }}` in `src/components/BpmCalculator.vue`.

## Out of scope

- Adding tests for `BpmCalculator.vue`.
- The duplicated tempo limits in `BpmCalculator.vue` (ticket 5).
- Removing or replacing the calculator.

## Steps

- [x] **1.** In `src/components/BpmCalculator.vue:22`, change "Adjusted BMP" to "Adjusted BPM". No new test. (check: `! grep -rn "BMP" src && grep -n "Adjusted BPM" src/components/BpmCalculator.vue && pnpm check`)
