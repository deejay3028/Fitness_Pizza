// Configures Playwright to run browser tests against the running app.
import { defineConfig } from '@playwright/test'

const baseURL = process.env.BROWSER_TEST_URL
if (!baseURL) throw new Error('Set BROWSER_TEST_URL to the disposable Compose stack before running browser tests.')

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  workers: 1, // Workflows share the demo account in a disposable Compose stack.
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  }
})
