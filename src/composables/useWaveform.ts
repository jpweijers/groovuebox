import { sampleLibrary } from '@/audio/SampleLibrary.ts'
import {
  BAR_COUNT,
  computeWaveform,
  displaySeconds,
  hitSeconds,
  type WaveformSample,
  type WaveformSettings,
} from '@/audio/waveform.ts'
import type { CurrentHit } from '@/domain/groovebox-state.interface.ts'
import type { Track } from '@/domain/track.interface.ts'
import { useRafFn } from '@vueuse/core'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'

/**
 * What the display shows for a track:
 * - `bars`: the heights, in percent, of its sample with its settings applied. Empty without a
 *   track or a sample, while the sample loads and when it fails to load.
 * - `lit`: how many bars, counted from the left, are at full brightness. While a hit plays, the
 *   rest are dim, and more light up as the hit goes by. Without a hit, or when it has ended, all are.
 *
 * This is the only code that turns a sample into bars.
 */
export function useWaveform(
  track: MaybeRefOrGetter<Track | null>,
  hit: MaybeRefOrGetter<CurrentHit | undefined>,
) {
  const sample = shallowRef<WaveformSample | null>(null)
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

  function elapsedSeconds(current: CurrentHit): number {
    return Math.max(0, now.value - current.startedAt) / 1000
  }

  function isOver(): boolean {
    const current = toValue(hit)
    return !current || !sample.value || elapsedSeconds(current) >= hitSeconds(sample.value, current)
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

        sample.value = {
          // Copies: browsers empty these arrays as soon as the buffer is played
          channels: Array.from({ length: buffer.numberOfChannels }, (_, index) =>
            buffer.getChannelData(index).slice(),
          ),
          sampleRate: buffer.sampleRate,
        }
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
    setting('decay'),
    setting('distortion'),
    setting('filter'),
    setting('bitDepth'),
    setting('sampleRateReduction'),
  ] as const

  // At most once per frame while a knob turns: at once, then the latest values on the next frame
  let frame: number | null = null
  let pending = false

  function recompute(): void {
    pending = false

    const current = toValue(track)
    if (!current || !sample.value) {
      bars.value = []
      return
    }

    const { volume, pitch, decay, distortion, filter, bitDepth, sampleRateReduction } = current
    const values = { volume, pitch, decay, distortion, filter, bitDepth, sampleRateReduction }
    bars.value = computeWaveform(sample.value, values).map((bar) => bar * 100)

    frame ??= requestAnimationFrame(onFrame)
  }

  function onFrame(): void {
    frame = null
    if (pending) recompute()
  }

  watch(settings, () => {
    if (frame === null) recompute()
    else pending = true
  })

  // A new sample at once, so the bars never show the previous track's sample
  watch(() => sample.value, recompute, { immediate: true })

  onScopeDispose(() => {
    if (frame !== null) cancelAnimationFrame(frame)
  })

  const lit = computed(() => {
    const current = toValue(hit)
    if (!current || !sample.value || isOver()) return BAR_COUNT

    return Math.floor((elapsedSeconds(current) / displaySeconds(sample.value)) * BAR_COUNT)
  })

  return { bars, lit }
}
