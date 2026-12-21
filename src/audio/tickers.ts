import TickWorker from '@/audio/tickWorker.ts?worker'

/** Calls `onTick` repeatedly between `start()` and `stop()`. */
export type Ticker = {
  start(onTick: () => void): void
  stop(): void
}

export function createIntervalTicker(intervalMs: number): Ticker {
  let timer: ReturnType<typeof setInterval> | null = null

  return {
    start(onTick) {
      if (timer) clearInterval(timer)
      timer = setInterval(onTick, intervalMs)
    },
    stop() {
      if (!timer) return
      clearInterval(timer)
      timer = null
    },
  }
}

/**
 * Ticks from a dedicated Worker, so busy or throttled main-thread timers can't delay it.
 * One Worker is made on the first `start()` and reused after that.
 */
export function createWorkerTicker(intervalMs: number): Ticker {
  let worker: Worker | null = null
  let onTick: (() => void) | null = null

  function getWorker(): Worker {
    if (worker) return worker

    const created = new TickWorker()
    created.addEventListener('message', () => onTick?.())
    worker = created
    return created
  }

  return {
    start(callback) {
      onTick = callback
      getWorker().postMessage({ type: 'start', intervalMs })
    },
    stop() {
      onTick = null
      worker?.postMessage({ type: 'stop' })
    },
  }
}
