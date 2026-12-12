import { defineConfig } from '@playwright/test'

const origin = 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: 'tests/browser',
  testIgnore: 'mobile-live*.spec.ts',
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: origin, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true } }],
  webServer: {
    command: 'npm run dev:demo -- --port 4173',
    url: origin + '/m/',
    reuseExistingServer: false,
  },
})
