/**
 * Checks for a new version of the app each time it comes back on screen.
 *
 * The service worker looks for an update only when the page loads. A home-screen app on iOS is
 * resumed rather than reloaded, so without this it would keep running the old version until it is
 * closed in the app switcher. With `registerType: 'autoUpdate'` a new version found here installs
 * and reloads the page by itself.
 */
export function updateOnResume(
  registration: Pick<ServiceWorkerRegistration, 'update' | 'installing'>,
  doc: Document = document,
  nav: Pick<Navigator, 'onLine'> = navigator,
): () => void {
  function onVisibilityChange() {
    if (doc.visibilityState !== 'visible') return
    if (registration.installing || !nav.onLine) return
    // Offline or the server is down: the app keeps running the version it has.
    registration.update().catch(() => {})
  }

  doc.addEventListener('visibilitychange', onVisibilityChange)
  return () => doc.removeEventListener('visibilitychange', onVisibilityChange)
}
