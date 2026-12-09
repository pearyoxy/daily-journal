/** True when running as the installed Home Screen app (not in a browser tab). */
export function isStandalone(): boolean {
  const mq =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false
  const ios = typeof navigator !== 'undefined' && (navigator as { standalone?: boolean }).standalone === true
  return mq || ios
}
