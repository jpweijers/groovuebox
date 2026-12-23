import { sampleLibrary } from '@/audio/SampleLibrary.ts'
import {
  BAR_COUNT,
  computeApproximateWaveform,
  computeWaveform,
  displaySeconds,
  hitEnd,
  makeWaveformCopies,
  type WaveformCopies,
  type WaveformSample,
  type WaveformSettings,
} from '@/audio/waveform.ts'
import { playedSeconds } from '@/domain/current-hit.ts'
import type { CurrentHit } from '@/domain/groovebox-state.interface.ts'
import type { Track } from '@/domain/track.interface.ts'
import { throttlePerFrame } from '@/composables/throttlePerFrame.ts'
import { useRafFn, useTimeoutFn } from '@vueuse/core'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'

/** How long the settings stay unchanged before a long sample is computed exactly. */
const EXACT_DELAY_MS = 200

/**
 * What the display shows for a track:
 * - `bars`: the heights, in percent, of its sample with its settings applied. Empty without a
 *   track or a sample, while the sample loads and when it fails to load. While the settings of a
 *   sample longer than 1 second change, they're approximate.
 * - `lit`: how many bars, counted from the left, are at full brightness. While a hit plays, the
 *   rest are dim, and more light up as the hit goes by, faster or slower with the tempo if the hit
 *   follows it. Without a hit, or when it has ended, all are.
 *
 * This is the only code that turns a sample into bars.
 */
export function useWaveform(
  track: MaybeRefOrGetter<Track | null>,
  hit: MaybeRefOrGetter<CurrentHit | undefined>,
) {
  const sample = shallowRef<(WaveformSample & { copies: WaveformCopies | null }) | null>(null)
  const now = ref(performance.now())

  // Only runs while a hit is going by
  const frames = useRafFn(
    () => {
      now.value = performance.now()
      if (isOver()) frames.pause()
    },
    { immediate: false },
  )

  // Also when the sample arrives: a hit can already be going by then
  watch(
    [() => toValue(hit), sample],
    ([current]) => {
      if (!current) return frames.pause()

      now.value = performance.now()
      frames.resume()
    },
    { immediate: true },
  )

  function isOver(): boolean {
    const current = toValue(hit)
    if (!current || !sample.value) return true

    const { sampleSeconds, envelopeSeconds } = hitEnd(sample.value, current)
    return (
      playedSeconds(current, now.value) >= sampleSeconds ||
      (now.value - current.startedAt) / 1000 >= envelopeSeconds
    )
  }

  watch(
    () => toValue(track)?.sampleUrl ?? '',
    async (url) => {
      sample.value = null
      if (!url) return

      try {
        const buffer = await sampleLibrary.load(url)
        // The selection may have moved on while loading
        if (url !== toValue(track)?.sampleUrl) return

        const loaded = {
          // Copies: browsers empty these arrays as soon as the buffer is played
          channels: Array.from({ length: buffer.numberOfChannels }, (_, index) =>
            buffer.getChannelData(index).slice(),
          ),
          sampleRate: buffer.sampleRate,
        }
        sample.value = { ...loaded, copies: makeWaveformCopies(loaded) }
      } catch {
        // The display stays empty. Play reports its own error when it loads the sample
      }
    },
    { immediate: true },
  )

  const bars = shallowRef<number[]>([])

  // Only the sample and the settings the picture uses: playback never gets here
  const setting =
    <Name extends keyof WaveformSettings>(name: Name) =>
    () =>
      toValue(track)?.[name]
  const settings = [
    setting('volume'),
    setting('pitch'),
    setting('attack'),
    setting('hold'),
    setting('decay'),
    setting('distortion'),
    setting('filter'),
    setting('bitDepth'),
    setting('sampleRateReduction'),
  ] as const

  /** Computes the bars, from the copies of a long sample unless `exact`. */
  function recompute(exact: boolean): void {
    const current = toValue(track)
    if (!current || !sample.value) {
      bars.value = []
      return
    }

    const { volume, pitch, attack, hold, decay, distortion, filter } = current
    const { bitDepth, sampleRateReduction } = current
    const sound = { volume, pitch, attack, hold, decay }
    const values = { ...sound, distortion, filter, bitDepth, sampleRateReduction }
    const { copies } = sample.value
    const heights =
      exact || !copies
        ? computeWaveform(sample.value, values)
        : computeApproximateWaveform(copies, values)
    // DRIVE and the filter can push a peak above full height
    bars.value = heights.map((bar) => Math.min(1, bar) * 100)
  }

  // At most once per frame while a knob turns: at once, then the latest values on the next frame
  const throttledRecompute = throttlePerFrame(() => recompute(false))

  // Also drops a waiting approximate run, which would replace the exact picture
  function recomputeExactly(): void {
    exactRun.stop()
    throttledRecompute.cancel()
    recompute(true)
  }

  // Every start begins the wait again
  const exactRun = useTimeoutFn(recomputeExactly, EXACT_DELAY_MS, { immediate: false })

  watch(settings, () => {
    throttledRecompute()
    if (sample.value?.copies) exactRun.start()
  })

  // A new sample at once, so the bars never show the previous track's sample
  watch(() => sample.value, recomputeExactly, { immediate: true })

  onScopeDispose(throttledRecompute.cancel)

  const lit = computed(() => {
    const current = toValue(hit)
    if (!current || !sample.value || isOver()) return BAR_COUNT

    return Math.floor(
      (playedSeconds(current, now.value) / displaySeconds(sample.value)) * BAR_COUNT,
    )
  })

  return { bars, lit }
}
