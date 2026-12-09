// vitest alias target for `virtual:pwa-register/react` (provided by vite-plugin-pwa at build time only).
export function useRegisterSW() {
  return {
    needRefresh: [false, () => {}] as const,
    offlineReady: [false, () => {}] as const,
    updateServiceWorker: async () => {},
  }
}
