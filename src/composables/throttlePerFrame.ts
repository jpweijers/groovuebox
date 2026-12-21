export interface ThrottledPerFrame<Args extends unknown[]> {
  (...args: Args): void
  /** Runs a pending call now, with the latest arguments. */
  flush(): void
  /** Drops a pending call. */
  cancel(): void
}

/**
 * Limits `fn` to one run per animation frame, leading and trailing: the first call runs at once,
 * more calls in the same frame run once on the next frame, with the latest arguments.
 */
export function throttlePerFrame<Args extends unknown[]>(
  fn: (...args: Args) => void,
): ThrottledPerFrame<Args> {
  let frame: number | null = null
  let pendingArgs: Args | null = null

  function run(args: Args): void {
    pendingArgs = null
    fn(...args)
    frame ??= requestAnimationFrame(onFrame)
  }

  function onFrame(): void {
    frame = null
    if (pendingArgs) run(pendingArgs)
  }

  const throttled = ((...args: Args) => {
    if (frame === null) run(args)
    else pendingArgs = args
  }) as ThrottledPerFrame<Args>

  throttled.flush = () => {
    if (pendingArgs) run(pendingArgs)
  }

  throttled.cancel = () => {
    pendingArgs = null
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
  }

  return throttled
}
