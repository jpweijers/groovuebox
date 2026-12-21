# Scheduler timer that UI work can't delay

## Goal
The tick that drives `SequenceScheduler.schedule()` comes from a dedicated Worker instead of a main-thread `setInterval`, so main-thread timer throttling no longer delays when hits are scheduled. Scheduling stays on the main thread, because it needs the `AudioContext`. Only the tick moves.

## Decisions
- **Worker tick, lookahead unchanged.** `SCHEDULER_INTERVAL_MS` (25 ms) and `AUDIO_LOOKAHEAD_SECONDS` (100 ms) stay as they are, so edits and mute respond as fast as now.
- **Required injection.** `SchedulerOptions` gets a required `ticker: Ticker`, where `Ticker = { start(onTick: () => void): void; stop(): void }`. `SequenceScheduler` no longer calls `setInterval` itself.
- **Two tickers** in `src/audio/tickers.ts`:
  - `createIntervalTicker(intervalMs)`: the current `setInterval`. Used by `SequenceScheduler.spec.ts`.
  - `createWorkerTicker(intervalMs)`: used by `useGroovebox.ts`.
- **One long-lived Worker, controlled by messages.** It is created lazily on the first `start()` (so importing `useGroovebox` stays safe in jsdom) and never terminated. `start()` posts `{ type: 'start', intervalMs }` and `stop()` posts `{ type: 'stop' }`. The worker (`src/audio/tickWorker.ts`) runs `setInterval(() => postMessage('tick'), intervalMs)` while started. Nothing ticks while playback is stopped.
- **No fallback** to `setInterval` when creating the Worker fails: every browser this PWA targets supports Workers.
- **Visual timers stay** on the main thread (`visualTimers`, one `setTimeout` per step or hit): they only drive the UI.
- **Testing in jsdom:** a `FakeWorker` stubbed with `vi.stubGlobal('Worker', …)` stands in for the real Worker in the ticker test and in every spec that presses play through `useGroovebox`. `tickWorker.ts` itself is checked by hand and by `type-check`.
- `SCHEDULER_INTERVAL_MS` is exported so `useGroovebox` and the spec can use it.

## Precedents to reuse
- Worker import: `import bitcrusherUrl from '@/audio/Bitcrusher.ts?worker&url'` in `AudioEngine.ts`. Use Vite's `?worker` import (constructor) for `tickWorker.ts` the same way.
- Test fake: `src/__tests__/fakeWebAudio.ts` (with `fakeWebAudio.spec.ts`) is the pattern for `src/__tests__/fakeWorker.ts`.
- Scheduler tests: keep the existing `vi.useFakeTimers()` + `advance()` style in `SequenceScheduler.spec.ts`. Only the constructor call gains `ticker: createIntervalTicker(25)`.

## Out of scope
- Changing the lookahead, interval or start delay.
- Moving the visual step/hit timers off `setTimeout`.
- Moving any scheduling logic into the Worker or into an AudioWorklet.
- A fallback for environments without Workers.

## Steps

- [ ] **1.** Add `Ticker` and `createIntervalTicker` in `src/audio/tickers.ts`. `SequenceScheduler` takes a required `ticker` and calls `ticker.start(() => this.schedule())` and `ticker.stop()` instead of `setInterval`/`clearInterval`. `useGroovebox.ts` and `SequenceScheduler.spec.ts` pass `createIntervalTicker(SCHEDULER_INTERVAL_MS)` (behaviour unchanged). New tests with a hand-rolled fake ticker: `start()` starts it once even if called twice, `stop()` stops it, and each tick schedules the hits that are due. (check: `pnpm test:unit --run src/__tests__/SequenceScheduler.spec.ts` and `pnpm type-check`)
- [ ] **2.** Add `src/__tests__/fakeWorker.ts`: a `FakeWorker` that records `postMessage` calls and can send a `message` event back, with a small spec. (check: `pnpm test:unit --run src/__tests__/fakeWorker.spec.ts`)
- [ ] **3.** Add `src/audio/tickWorker.ts` and `createWorkerTicker`: lazy creation on the first `start()`, one Worker reused across start/stop, `start()` posts `start` with the interval, `stop()` posts `stop`, and a `tick` message calls `onTick`. Tests use `FakeWorker`. (check: `pnpm test:unit --run src/__tests__/tickers.spec.ts` and `pnpm type-check`)
- [ ] **4.** `useGroovebox.ts` passes `createWorkerTicker(SCHEDULER_INTERVAL_MS)`. Every spec that presses play through `useGroovebox` (at least `useGroovebox.spec.ts` and `Parameters.spec.ts`) stubs `Worker` with `FakeWorker`. (check: `pnpm check`)
- [ ] **5.** By hand on Android via `pnpm dev:device`: during playback, switch pages and turn knobs for about 30 s; no late or squeezed hits. Also check that play/stop/play starts cleanly. (check: manual, result noted in the ticket)
