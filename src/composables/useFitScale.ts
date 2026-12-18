import { useElementSize } from '@vueuse/core'
import { computed, type Ref } from 'vue'

/** A width and a height, in CSS pixels. */
export interface Size {
  width: number
  height: number
}

/**
 * How far to scale something of the natural size down so it fits the available space.
 * Never scales up. With any size of 0 (not measured yet, or jsdom) it is 1.
 */
export function fitScale(available: Size, natural: Size): number {
  if (!available.width || !available.height || !natural.width || !natural.height) return 1
  return Math.min(1, available.width / natural.width, available.height / natural.height)
}

/**
 * Scales the device down to fit the scene:
 * - `scale`: what to put in the device's `transform: scale()`.
 * - `width`, `height`: the device's scaled size, for the wrapper around it.
 *
 * The scene is measured inside its padding. The device is measured with its border and padding:
 * a transform doesn't change that measurement, so it stays the natural size.
 */
export function useFitScale(
  scene: Ref<HTMLElement | null | undefined>,
  device: Ref<HTMLElement | null | undefined>,
) {
  const available = useElementSize(scene, { width: 0, height: 0 }, { box: 'content-box' })
  const natural = useElementSize(device, { width: 0, height: 0 }, { box: 'border-box' })

  const scale = computed(() =>
    fitScale(
      { width: available.width.value, height: available.height.value },
      { width: natural.width.value, height: natural.height.value },
    ),
  )
  const width = computed(() => natural.width.value * scale.value)
  const height = computed(() => natural.height.value * scale.value)

  return { scale, width, height }
}
