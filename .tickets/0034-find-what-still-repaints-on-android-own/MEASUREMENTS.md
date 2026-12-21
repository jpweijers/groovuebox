## Measurements so far

Global page, 8 tracks, code as of `7b4451b`, one session, Console experiments in this order.
Columns per run: fps · median frame ms · p95 frame ms · frames over 20 ms · long frames (>50 ms)
· long frame total ms · long frame script ms.

| Set | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Baseline | 43.5 · 16.7 · 49.9 · 138 · 22 · 1416 · 569 | 44.9 · 16.7 · 49.9 · 116 · 22 · 1477 · 590 | 43.8 · 16.7 · 50.0 · 121 · 23 · 1406 · 621 |
| LCD own layer | 43.7 · 16.7 · 49.9 · 126 · 20 · 1384 · 475 | 44.2 · 16.7 · 49.8 · 132 · 17 · 954 · 297 | 41.6 · 16.7 · 50.0 · 121 · 31 · 2140 · 849 |
| Step row own layer | 43.7 · 16.7 · 49.9 · 126 · 24 · 1609 · 777 | 43.3 · 16.7 · 50.0 · 127 · 23 · 1553 · 574 | 41.9 · 16.7 · 50.0 · 122 · 24 · 1670 · 529 |
| No encoder blur | 38.9 · 16.7 · 50.0 · 120 · 26 · 2379 · 912 | 42.7 · 16.7 · 50.0 · 123 · 31 · 2114 · 907 | 44.3 · 16.7 · 49.9 · 123 · 20 · 1163 · 523 |
| No LED glow | 43.5 · 16.7 · 49.9 · 122 · 27 · 1791 · 716 | 45.2 · 16.7 · 49.8 · 119 · 19 · 1172 · 446 | 43.2 · 16.7 · 49.9 · 125 · 21 · 1432 · 561 |
| No blend modes | 43.4 · 16.7 · 49.8 · 126 · 22 · 1528 · 622 | 43.8 · 16.7 · 49.8 · 127 · 21 · 1374 · 467 | 43.8 · 16.7 · 49.9 · 119 · 20 · 1438 · 557 |
| All five | 41.8 · 16.7 · 49.9 · 131 · 22 · 1678 · 604 | 44.5 · 16.7 · 49.8 · 121 · 16 · 1100 · 453 | 44.2 · 16.7 · 49.9 · 128 · 18 · 1144 · 388 |
| Baseline at the end | 42.9 · 16.7 · 49.9 · 127 · 28 · 1821 · 786 | 43.4 · 16.7 · 49.9 · 125 · 26 · 1690 · 666 | 41.9 · 16.7 · 49.9 · 129 · 14 · 1141 · 321 |

Console lines used (reload between sets):
- LCD: `document.querySelector('.display').style.willChange = 'transform'`
- Step row: `document.querySelector('.steps').style.willChange = 'transform'`
- Blur: `document.head.insertAdjacentHTML('beforeend', '<style>.knob::after { filter: none !important }</style>')`
- Glow: `document.head.insertAdjacentHTML('beforeend', '<style>.led.on { box-shadow: none !important }</style>')`
- Blend: `document.head.insertAdjacentHTML('beforeend', '<style>.face, .wood { background-blend-mode: normal !important }</style>')`
- All five: all of the above.


## Built in: LCD and step row on their own layers (step 2, `853c812`)

Global page, 8 tracks, one session, in this order: `main`, this build, `main` again. Production
builds, no Console lines. Columns as in ticket 31's `MEASUREMENTS.md`.

### `main`

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 40.3 | 16.7 | 49.9 | 131 | 25 | 2222 | 691 |
| 2 | 44.8 | 16.7 | 49.8 | 121 | 19 | 1252 | 430 |
| 3 | 45.5 | 16.7 | 33.6 | 128 | 19 | 1152 | 445 |

### This build

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 46.7 | 16.7 | 49.6 | 110 | 20 | 1272 | 509 |
| 2 | 43.7 | 16.7 | 49.8 | 134 | 19 | 1222 | 600 |
| 3 | 44.3 | 16.7 | 49.7 | 131 | 23 | 1541 | 607 |

### `main` again

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 37.9 | 16.7 | 66.3 | 116 | 24 | 2424 | 728 |
| 2 | 39.5 | 16.7 | 50.0 | 124 | 25 | 2329 | 754 |
| 3 | 42.2 | 16.7 | 49.9 | 126 | 21 | 1601 | 598 |

### Middle values (spread in brackets)

| Global page, 8 tracks | fps | long frame total ms | long frame script ms |
|---|---|---|---|
| `main` | 44.8 (40.3–45.5) | 1252 (1152–2222) | 445 |
| This build | 44.3 (43.7–46.7) | 1272 (1222–1541) | 600 |
| `main` again | 39.5 (37.9–42.2) | 2329 (1601–2424) | 728 |

### Decision: revert the `will-change` lines

The rule (SPEC.md, Decisions): keep them only if this build's middle value beats both `main`
middle values on fps and on long frame total ms. Against the first `main` it loses on both
(44.3 vs 44.8 fps, 1272 vs 1252 ms), so they are reverted in step 4. The removal of the unused
`background-blend-mode` on `.wood::after` (step 1) stays.

- This build looks better than the second `main` (39.5 fps, 2329 ms), but that run came last and
  the session slowed down towards the end, as in the Console experiments.
- Built in, the two layers give the same result as from the Console: no gain beyond the spread.
  Paint of the LCD and the step row is not what holds the page back.