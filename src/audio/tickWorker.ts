/// <reference lib="webworker" />

/** Ticks while started. Runs in its own thread, so main-thread work can't delay the ticks. */
type Command = { type: 'start'; intervalMs: number } | { type: 'stop' }

let timer: ReturnType<typeof setInterval> | null = null

function stop() {
  if (timer === null) return
  clearInterval(timer)
  timer = null
}

self.addEventListener('message', (event: MessageEvent<Command>) => {
  stop()

  if (event.data.type === 'start') {
    timer = setInterval(() => self.postMessage('tick'), event.data.intervalMs)
  }
})
