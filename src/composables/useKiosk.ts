import { useEventListener, useWakeLock } from '@vueuse/core'
import { onMounted } from 'vue'

/**
 * Keeps the browser out of the way when the groovebox stands on a table at a party:
 * - the screen stays on (Screen Wake Lock), requested on mount. If that failed or the lock isn't
 *   active, it is requested again on the first `pointerdown`, a user gesture some browsers need.
 *   `useWakeLock` itself requests it again when the page becomes visible.
 * - no iOS pinch gesture (`gesturestart`) and no long-press menu (`contextmenu`) on the page.
 */
export function useKiosk() {
  const { isActive, request } = useWakeLock()

  function requestWakeLock() {
    // Not supported or not allowed (yet): the groovebox works without it.
    request('screen').catch(() => {})
  }

  onMounted(requestWakeLock)

  const stopPointerdown = useEventListener(document, 'pointerdown', () => {
    if (!isActive.value) requestWakeLock()
    stopPointerdown()
  })

  const preventDefault = (event: Event) => event.preventDefault()
  useEventListener(document, 'gesturestart', preventDefault)
  useEventListener(document, 'contextmenu', preventDefault)
}
