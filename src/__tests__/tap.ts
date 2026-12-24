import { nextTick } from 'vue'

/** A tap as a second finger gives it: pointer events, but no `click`. */
export async function tap(target: Element, pointerId = 1): Promise<void> {
  for (const type of ['pointerdown', 'pointerup']) {
    target.dispatchEvent(
      new PointerEvent(type, { pointerId, button: 0, bubbles: true, cancelable: true }),
    )
  }
  await nextTick()
}
