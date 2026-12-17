# Amber HardwareButton gets the wrong backlight colour

## Goal

`<HardwareButton color="amber" active>` gets the `--light-amber` backlight instead of the plain `orange` fallback.

## Decisions

- Rename the CSS class `.backlight-orange` to `.backlight-amber`, and keep `'amber'` in `BacklightColor`, even though nothing passes it yet.
- No new test. A grep and the existing checks are enough.

## Precedents to reuse

- The other backlight classes in `src/components/Hardware/HardwareButton.vue`: `.backlight-<color>` sets `--backlight-color: var(--light-<color>)`, where `<color>` is the name in `BacklightColor`.

## Out of scope

- The `--backlight-color: orange` default in the `*` rule.
- Using amber on any button.
- Adding tests for `HardwareButton.vue`.

## Steps

- [x] **1.** In `src/components/Hardware/HardwareButton.vue:94`, rename `.backlight-orange` to `.backlight-amber`. No new test. (check: `! grep -rn "backlight-orange" src && grep -A1 "^\.backlight-amber {" src/components/Hardware/HardwareButton.vue | grep "var(--light-amber)" && pnpm check`)
