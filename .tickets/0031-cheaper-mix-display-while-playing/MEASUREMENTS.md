# Measurements

Frame rate and main-thread load on the Samsung tablet, 8 tracks playing.

## How to measure

1. Serve a production build from the Mac (dev mode adds Vue overhead that skews the numbers):

   ```sh
   pnpm build && pnpm preview     # serves on http://localhost:4173
   ```

2. Connect the tablet over USB (`adb`). On the Mac, open `chrome://inspect/#devices`, click
   **Port forwarding…**, add `4173` → `localhost:4173` and enable it. On the tablet, open
   `http://localhost:4173`.
3. Start 8 tracks playing and open the page to measure (global page or a track page).
4. In `chrome://inspect`, click **inspect** on the tab, open the **Console**, paste the snippet and
   press Enter. After 10 seconds it prints a table.
5. Run it 3 times. Single runs vary a lot, so compare the middle values.

To measure without the device's shadow (only for the experiments below, until the page is
reloaded), first run once:

```js
document.querySelector('.device').style.filter = 'none'
```

## The snippet

```js
(async () => {
  const seconds = 10
  const long = []
  const observer = new PerformanceObserver((list) => long.push(...list.getEntries()))
  observer.observe({ type: 'long-animation-frame' })

  const gaps = []
  let last = performance.now()
  const end = last + seconds * 1000
  await new Promise((done) => {
    const tick = (now) => {
      gaps.push(now - last)
      last = now
      now < end ? requestAnimationFrame(tick) : done()
    }
    requestAnimationFrame(tick)
  })
  observer.disconnect()

  gaps.sort((a, b) => a - b)
  const at = (p) => gaps[Math.floor(gaps.length * p)].toFixed(1)
  const sum = (xs) => Math.round(xs.reduce((a, b) => a + b, 0))
  console.table({
    fps: (gaps.length / seconds).toFixed(1),
    'median frame ms': at(0.5),
    'p95 frame ms': at(0.95),
    'frames over 20 ms': gaps.filter((g) => g > 20).length,
    'long frames (>50 ms)': long.length,
    'long frame total ms': sum(long.map((e) => e.duration)),
    'long frame script ms': sum(long.flatMap((e) => e.scripts.map((s) => s.duration))),
  })
})()
```

What the columns mean: **fps** is animation frames per second; **median** and **p95 frame** are
the time between frames; **frames over 20 ms** counts frames slower than ~50 fps; **long frames**
are animation frames over 50 ms, with their **total** time and the part of it spent in **script**.
The rest of the long-frame time is style, layout, paint and compositing.

## Before the change

Measured on the code as of `ed94067` (Release 0.1.0).

## Global page, shadow on (baseline)

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 3.8 | 265.5 | 865.3 | 36 | 32 | 9397 | 2403 |
| 2 | 1.9 | 332.9 | 1481.2 | 18 | 21 | 9652 | 5170 |
| 3 | 10.0 | 99.7 | 266.1 | 69 | 70 | 9385 | 1066 |

## Global page, shadow off

`.device`'s filter set to `none` from the Console.

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 33.4 | 16.7 | 83.1 | 110 | 78 | 5387 | 389 |
| 2 | 34.3 | 16.7 | 66.7 | 103 | 82 | 5320 | 334 |
| 3 | 34.3 | 16.7 | 66.6 | 105 | 86 | 5586 | 370 |

## Track page, shadow on

No mix display on this page.

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 16.6 | 33.3 | 183.1 | 97 | 56 | 6904 | 1286 |
| 2 | 14.9 | 49.9 | 166.5 | 109 | 59 | 7638 | 1621 |
| 3 | 16.6 | 33.3 | 183.1 | 98 | 58 | 7425 | 1658 |

## Track page, shadow off

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 35.3 | 16.7 | 83.3 | 93 | 41 | 5014 | 1578 |
| 2 | 33.7 | 16.7 | 83.3 | 98 | 39 | 4115 | 1536 |
| 3 | 36.6 | 16.7 | 66.6 | 104 | 34 | 3257 | 1168 |

## Summary (middle values)

| 8 tracks playing | Shadow on | Shadow off |
|---|---|---|
| **Global page** (mix display) | 3.8 fps · 9.4 s long frames | 34.3 fps · 5.4 s · 82 long frames |
| **Track page** (no mix) | 16.6 fps · 7.4 s | 35.3 fps · 4.1 s · 39 long frames |

- The `drop-shadow` filter on `.device` is the main cost on both pages.
- The mix display makes the shadow much worse (16.6 → 3.8 fps): every frame it repaints inside
  the filtered device.
- With the shadow off, the mix display costs little: the same fps, about 1.3 s more long-frame
  time and about twice as many long frames.
- Both pages stop at ~34 fps even without the shadow; that is out of scope for this ticket.


## After step 2: global page, shadow on its own layer

| Run | fps  | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
| --- | ---- | --------------- | ------------ | ----------------- | -------------------- | ------------------- | -------------------- |
| 1   | 44.3 | 16.7            | 50.0         | 101               | 24                   | 1943                | 615                  |
| 2   | 45.3 | 16.7            | 49.9         | 92                | 22                   | 1757                | 505                  |
| 3   | 45.0 | 16.7            | 50.0         | 92                | 21                   | 1744                | 498                  |

## Final build (after step 5): global page

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 35.9 | 16.7 | 66.7 | 124 | 33 | 2936 | 915 |
| 2 | 36.6 | 16.7 | 66.5 | 128 | 31 | 2709 | 861 |
| 3 | 37.7 | 16.7 | 66.6 | 119 | 25 | 2249 | 648 |

## Step 2's build again (`d7d3c62`), later session: global page

| Run | fps | median frame ms | p95 frame ms | frames over 20 ms | long frames (>50 ms) | long frame total ms | long frame script ms |
|---|---|---|---|---|---|---|---|
| 1 | 38.1 | 16.7 | 66.6 | 115 | 20 | 2220 | 668 |
| 2 | 34.9 | 16.7 | — | 122 | 31 | 2913 | 705 |
| 3 | 35.7 | 16.7 | 83.2 | 124 | 29 | 2818 | 682 |

### Change from the baseline (middle runs)

| Global page, 8 tracks | Baseline | Step 2 (first run) | Step 2 (again) | Final |
|---|---|---|---|---|
| fps | 3.8 | 45.0 | 35.7 | 36.6 (~10×) |
| median frame ms | 265.5 | 16.7 | 16.7 | 16.7 |
| p95 frame ms | 865.3 | 50.0 | 66.6–83.2 | 66.6 |
| frames over 20 ms | 36 | 92 | 122 | 124 |
| long frames (>50 ms) | 32 | 22 | 29 | 31 |
| long frame total ms | 9397 | 1757 | 2818 | 2709 (−71%) |
| long frame script ms | 2403 | 505 | 682 | 861 (−64%) |

- The final build is about 10 times as fast as the baseline: 3.8 → 36.6 fps, and long frames
  take 2.7 s instead of 9.4 s of every 10 s.
- The shadow on its own layer (step 2) accounts for almost all of that.
- Step 2's first measurement (45 fps) was a better session, not a better build: measured again
  later, step 2 gives 35.7 fps, the same as the final build.
- Steps 3–5 (one point string per shape, 30 updates a second) show no measurable difference on
  the tablet; their script time is within the spread between runs.