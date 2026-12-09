export interface UpdatableRegistration {
  update(): Promise<unknown>
}

/**
 * Checks for a new service worker on launch and whenever the app becomes
 * visible again. Never reloads anything itself. Returns a cleanup function.
 */
export function watchForUpdates(registration: UpdatableRegistration, doc: Document = document): () => void {
  const check = () => {
    registration.update().catch(() => {
      // offline or transient failure: try again at the next trigger
    })
  }
  const onVisibility = () => {
    if (doc.visibilityState === 'visible') check()
  }
  check()
  doc.addEventListener('visibilitychange', onVisibility)
  return () => doc.removeEventListener('visibilitychange', onVisibility)
}
