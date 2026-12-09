import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const BASE = '/daily-journal/'
const INDIGO = '#4338CA'

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    VitePWA({
      // Prompt-based updates: the app shows a banner, never reloads on its own.
      registerType: 'prompt',
      injectRegister: false,
      // Single self-contained sw.js: no importScripts of a CDN or extra file.
      workbox: {
        inlineWorkboxRuntime: true,
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,ico}'],
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        // Updates wait until the owner taps the prompt (no silent skipWaiting).
      },
      manifest: {
        id: BASE,
        name: 'บันทึก',
        short_name: 'บันทึก',
        description: 'บันทึกประจำวัน แผน และการทบทวน เก็บข้อมูลในเครื่องเท่านั้น',
        lang: 'th',
        dir: 'ltr',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        theme_color: INDIGO,
        background_color: INDIGO,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'apple-touch-icon-180x180.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
})
