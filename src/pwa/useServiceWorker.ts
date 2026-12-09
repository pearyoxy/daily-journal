import { useRegisterSW } from 'virtual:pwa-register/react'
import { watchForUpdates } from './swUpdate'

/** Thin wrapper over vite-plugin-pwa's hook (registerType: 'prompt'). */
export function useServiceWorker(): { needRefresh: boolean; update: () => void } {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) watchForUpdates(registration)
    },
  })
  return { needRefresh, update: () => void updateServiceWorker(true) }
}
