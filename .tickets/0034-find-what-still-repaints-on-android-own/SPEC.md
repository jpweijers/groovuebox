# Find what still repaints on Android: own layers and blur

## Goal
After ticket 31 the global page runs at ~36–44 fps on the Samsung tablet with 8 tracks playing.
The five suspects measured from the Console (LCD and step row on their own layers, no encoder
blur, no LED glow, no blend modes, and all five together) gave no gain beyond the spread between
runs: paint is not what still holds the page back. Those runs are in `MEASUREMENTS.md` in this
ticket's folder. Done is: the three changes that cannot change the look built in, and a
production build with them measured against `main` in the same session, with a decision to keep
or revert them based on those numbers.

## Decisions
- **Only changes that leave the look the same are built in:**
  - `will-change: transform` on `.display` in `HardwareLCD.vue` (LCD on its own layer).
  - `will-change: transform` on `.steps` in `Sequencer.vue` (step row on its own layer).
  - Remove `background-blend-mode` from `.wood::after` in `HardwareDevice.vue`: it has no
    background, so the line does nothing.
- **Not built in, because they change the look:** removing the encoders' `blur(4px)`, the LED
  glow, or the blend modes on `.face` and `.wood`; baking the textures into an image.
- **`will-change`, not `contain: paint`:** `contain: paint` would clip the steps' `box-shadow`,
  which reaches below them.
- **`.wood`'s misplaced `background-size`** (before the `background` shorthand, which resets
  it) stays as it is: fixing it would change how the wood looks.
- **Measured as in ticket 31:** ticket 31's console snippet, Samsung tablet, `chrome://inspect`
  over `adb`, production build (`pnpm build && pnpm preview`, port 4173 forwarded), 8 tracks
  playing, global page, 3 runs per set. Because sessions drift (the baseline moved between 1141
  and 1821 ms of long frames in one session), the build is measured between two baselines of
  `main` in the same session: `main`, this build, `main` again.
- **Keep or revert:** the two `will-change` lines stay only if the build's middle run is better
  than both baselines' middle runs on fps and long frame total ms. Otherwise they are reverted,
  because extra layers cost GPU memory for nothing. The dead-CSS removal stays either way.

## Precedents to reuse
- `.tickets/0031-cheaper-mix-display-while-playing/MEASUREMENTS.md`: the snippet, how to run it,
  the table format (one row per run), and a "change from the baseline" table with middle values.
- The `.device::before` shadow layer in `HardwareDevice.vue` (ticket 31, step 2): `will-change:
  transform` with a one-line comment saying why it has its own layer.

## Out of scope
- Changes that alter the look (blur, glow, blend modes, baked textures).
- The track page's sweep (ticket 35).
- The scheduler's timer (ticket 32).
- Finding what else causes the remaining ~1–2 s of long frames.

## Steps

- [x] **1.** Remove `background-blend-mode` from `.wood::after` in `HardwareDevice.vue`. (check: `pnpm check` passes)
- [x] **2.** Add `will-change: transform` to `.display` in `HardwareLCD.vue` and to `.steps` in `Sequencer.vue`, each with a one-line comment as on `.device::before`. (check: `pnpm check` passes; a screenshot of the global page on the tablet looks the same as on `main`)
- [x] **3.** Measure on the tablet, global page, in one session: `main`, this build, `main` again, 3 runs each, and add them to `MEASUREMENTS.md` with a table of middle values and the keep-or-revert decision as defined in Decisions. (check: the 3 sets are in the file and the decision follows the rule)
- [x] **4.** If step 3 decided to revert: remove the two `will-change` lines and their comments. If it decided to keep them, mark this step done without a change. (check: `pnpm check` passes; the code matches step 3's decision)
