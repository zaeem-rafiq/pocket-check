import { defineConfig, devices } from '@playwright/test'

// A port of its own, never reused, so the test cannot run against another session's server.
const PORT = 5317

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // The e2e mode swaps the server for a stand-in (src/testing), so no test reaches Convex or Revyl.
    command: `npm run dev -- --mode e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
})
