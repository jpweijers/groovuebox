/** What `sample` gives: the sample, or why it isn't there. `null` is a track without a sample. */
export type SampleState = AudioBuffer | 'loading' | 'failed' | null

/** Loads samples and keeps them, so that playing one later does not fetch it again. */
class SampleLibrary {
  /** Loads in progress and done. A failed one is removed, so that the next `load` tries again. */
  private readonly loads = new Map<string, Promise<AudioBuffer>>()
  private readonly samples = new Map<string, AudioBuffer>()
  /** Samples that could not be loaded. `sample` does not try them again until `prepare` or a `load` succeeds. */
  private readonly failed = new Set<string>()
  private readonly listeners: ((url: string) => void)[] = []

  /**
   * Loads a sample for the display. Always tries, also after a failure. Calls in progress share one load.
   * Needs no click: it creates no `AudioContext`.
   */
  load(url: string): Promise<AudioBuffer> {
    const existing = this.loads.get(url)
    if (existing) return existing

    const loading = fetchSample(url).then(
      (sample) => {
        this.samples.set(url, sample)
        this.failed.delete(url)
        this.settle(url)
        return sample
      },
      (error: unknown) => {
        this.loads.delete(url)
        // Remembered before the listeners hear of it, so that they don't start the load again
        this.failed.add(url)
        this.settle(url)
        throw error
      },
    )
    this.loads.set(url, loading)

    return loading
  }

  /** Loads the samples for playing. Forgets all failures first. A sample that fails only silences its own track. */
  async prepare(urls: string[]): Promise<void> {
    this.failed.clear()
    await Promise.all(urls.filter(Boolean).map((url) => this.load(url).catch(() => {})))
  }

  /** The sample if it is there. If not, starts loading it, unless it is loading already or has failed. */
  sample(url: string): SampleState {
    if (!url) return null

    const sample = this.samples.get(url)
    if (sample) return sample
    if (this.failed.has(url)) return 'failed'

    if (!this.loads.has(url)) this.load(url).catch(() => {})
    return 'loading'
  }

  /** Calls `listener` after every load that succeeds or fails, whichever method started it. */
  onSettled(listener: (url: string) => void): void {
    this.listeners.push(listener)
  }

  private settle(url: string): void {
    for (const listener of this.listeners) listener(url)
  }
}

/** Decoded without an `AudioContext`, which browsers only allow after a click. */
async function fetchSample(url: string): Promise<AudioBuffer> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`Could not load sample from "${url}"`)
  }

  // Any context can decode. The sample rate is only that of the decoded buffer: playing converts it
  const decoder = new OfflineAudioContext(1, 1, 44_100)
  return decoder.decodeAudioData(await response.arrayBuffer())
}

export const sampleLibrary = new SampleLibrary()
