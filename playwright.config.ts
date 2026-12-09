import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

// `npm run e2e` builds first (see package.json), then this serves dist/ with
// `vite preview` at /daily-journal/ and runs the offline test.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 820, height: 1180 },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/daily-journal/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
