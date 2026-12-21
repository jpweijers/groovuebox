import { vi } from 'vitest'

type Listener = (event: MessageEvent) => void

/** Minimal Worker stand-in: jsdom has none. Records what is posted to it and can send messages back. */
export class FakeWorker {
  /** Every worker made, in creation order. Clear it between tests. */
  static readonly instances: FakeWorker[] = []

  /** What was posted to the worker, in call order. */
  readonly posted: unknown[] = []
  onmessage: Listener | null = null
  private readonly listeners = new Set<Listener>()

  constructor(..._args: unknown[]) {
    FakeWorker.instances.push(this)
  }

  postMessage(message: unknown) {
    this.posted.push(message)
  }

  addEventListener(_type: 'message', listener: Listener) {
    this.listeners.add(listener)
  }

  removeEventListener(_type: 'message', listener: Listener) {
    this.listeners.delete(listener)
  }

  terminate() {}

  /** The worker sends `data` to the page. */
  send(data: unknown) {
    const event = new MessageEvent('message', { data })
    this.onmessage?.(event)
    for (const listener of this.listeners) listener(event)
  }
}

/** A FakeWorker that ticks like `tickWorker.ts`, on `setInterval`, so fake timers drive it. */
export class TickingFakeWorker extends FakeWorker {
  private timer: ReturnType<typeof setInterval> | null = null

  override postMessage(message: unknown) {
    super.postMessage(message)

    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null

    const command = message as { type: string; intervalMs?: number }
    if (command.type === 'start') {
      this.timer = setInterval(() => this.send('tick'), command.intervalMs)
    }
  }
}

/** Stands in for the Worker of the scheduler's ticker. Undo it with `vi.unstubAllGlobals()`. */
export function installFakeTickWorker() {
  FakeWorker.instances.length = 0
  vi.stubGlobal('Worker', TickingFakeWorker)
}
