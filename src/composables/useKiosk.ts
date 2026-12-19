import { useEventListener, useWakeLock } from '@vueuse/core'
import { onMounted } from 'vue'

/**
 * Keeps the browser out of the way when the groovebox stands on a table at a party:
 * - the screen stays on (Screen Wake Lock), requested on mount. Whenever the lock is missing or
 *   released, it is requested again on the next `pointerdown`, a user gesture some browsers need.
 *   iOS can release the lock while the page stays visible, and refuses a new one without a gesture.
 *   `useWakeLock` itself requests it again when the page becomes visible.
 * - no iOS pinch gesture (`gesturestart`) and no long-press menu (`contextmenu`) on the page.
 */
export function useKiosk() {
  const { sentinel, request } = useWakeLock()

  function requestWakeLock() {
    // Not supported or not allowed (yet): the groovebox works without it.
    request('screen').catch(() => {})
  }

  onMounted(requestWakeLock)

  useEventListener(document, 'pointerdown', () => {
    if (!sentinel.value || sentinel.value.released) requestWakeLock()
  })

  const preventDefault = (event: Event) => event.preventDefault()
  useEventListener(document, 'gesturestart', preventDefault)
  useEventListener(document, 'contextmenu', preventDefault)
}
