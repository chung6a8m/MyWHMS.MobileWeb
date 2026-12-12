import { defineConfig } from '@playwright/test'
import demo from './playwright.config'

const origin = 'http://127.0.0.1:4174'
export default defineConfig({
  ...demo,
  testIgnore: [],
  testMatch: 'mobile-live*.spec.ts',
  use: { ...demo.use, baseURL: origin },
  webServer: {
    command: 'npm run dev -- --port 4174',
    url: origin + '/m/',
    reuseExistingServer: false,
  },
})
