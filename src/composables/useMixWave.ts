import { audioEngine } from '@/audio/AudioEngine.ts'
import { addMix, EMPTY_MIX_WAVE, heardColumns, isSilent } from '@/audio/mix-wave.ts'
import type { Compression } from '@/domain/sound-parameters.ts'
import { useRafFn } from '@vueuse/core'
import { computed, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * The last 2 seconds of the whole mix as you hear it, before and after the compressor, as `columns`
 * from old to new. What the output latency still holds up is left out. Only measures while `active`,
 * and starts empty each time it becomes active. After a stop it goes on until echoes and reverb have
 * rung out.
 */
export function useMixWave(
  active: MaybeRefOrGetter<boolean>,
  isPlaying: MaybeRefOrGetter<boolean>,
  compression: MaybeRefOrGetter<Pick<Compression, 'makeup'>>,
) {
  const wave = shallowRef(EMPTY_MIX_WAVE)
  /** In seconds, at the last measurement. */
  const latency = shallowRef(0)

  // The engine cancels the automatic gain, so the knob is the only gain behind the compressor
  const makeupDb = computed(() => toValue(compression).makeup)

  const frames = useRafFn(
    () => {
      const mix = audioEngine.readMix()
      if (mix) {
        wave.value = addMix(wave.value, mix, makeupDb.value)
        latency.value = audioEngine.outputLatency
      }

      // Without a mix nothing has played yet, so nothing can ring out either
      if (!toValue(isPlaying) && (!mix || isSilent(wave.value, latency.value))) frames.pause()
    },
    // 30 is enough to look smooth. Nothing is lost: `readMix` holds ~170 ms and `addMix` fills gaps
    { immediate: false, fpsLimit: 30 },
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

  return { columns: computed(() => heardColumns(wave.value, latency.value)) }
}
