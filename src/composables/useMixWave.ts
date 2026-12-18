import { audioEngine } from '@/audio/AudioEngine.ts'
import { makeupGainDb } from '@/audio/compression.ts'
import { addMix, EMPTY_MIX_WAVE, isSilent } from '@/audio/mix-wave.ts'
import type { Compression } from '@/domain/sound-parameters.ts'
import { useRafFn } from '@vueuse/core'
import { computed, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * The last 2 seconds of the whole mix, before and after the compressor, as `columns` from old to
 * new. Only measures while `active`, and starts empty each time it becomes active. After a stop it
 * goes on until echoes and reverb have rung out.
 */
export function useMixWave(
  active: MaybeRefOrGetter<boolean>,
  isPlaying: MaybeRefOrGetter<boolean>,
  compression: MaybeRefOrGetter<Pick<Compression, 'threshold' | 'ratio'>>,
) {
  const wave = shallowRef(EMPTY_MIX_WAVE)

  const makeupDb = computed(() => {
    const { threshold, ratio } = toValue(compression)
    return makeupGainDb(threshold, ratio)
  })

  const frames = useRafFn(
    () => {
      const mix = audioEngine.readMix()
      if (mix) wave.value = addMix(wave.value, mix, makeupDb.value)

      // Without a mix nothing has played yet, so nothing can ring out either
      if (!toValue(isPlaying) && (!mix || isSilent(wave.value))) frames.pause()
    },
    { immediate: false },
  )

  watch(
    () => toValue(active),
    (isActive) => {
      wave.value = EMPTY_MIX_WAVE
      if (isActive) frames.resume()
      else frames.pause()
    },
    { immediate: true },
  )

  watch(
    () => toValue(isPlaying),
    (playing) => {
      if (playing && toValue(active)) frames.resume()
    },
  )

  return { columns: computed(() => wave.value.columns) }
}
